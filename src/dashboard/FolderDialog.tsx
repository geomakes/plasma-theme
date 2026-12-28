import { useEffect, useId, useState, type FormEvent } from 'react';
import { Button, Dialog, Input, Label } from '@pterodactyl/sdk';
import { createFolder, updateFolder } from './dashboardApi';
import { describeApiError, validationErrors } from '../core/api/request';
import { useT } from '../i18n';
import { DEFAULT_FOLDER_COLOUR, FOLDER_COLOURS, slugify, type ServerFolder } from './folderTree';
import { useAutoFocus } from '../ui/focus';

export interface FolderDialogProps {
    readonly open: boolean;
    readonly mode: 'create' | 'edit';
    /** Parent of a new folder; null at the root. */
    readonly parentId: number | null;
    /** The folder being edited; null when creating. */
    readonly folder: ServerFolder | null;
    readonly onClose: () => void;
    /** Called after the API accepted the change; the list refetches and confirms. */
    readonly onSaved: (message: string) => void;
}

/**
 * Create or edit a folder: name, optional link-name slug and one colour from the Plasma folder
 * palette (the edit dialog also takes any hex). Server validation messages are shown in place.
 */
export function FolderDialog({ open, mode, parentId, folder, onClose, onSaved }: FolderDialogProps) {
    const { t } = useT('dashboard');
    const nameId = useId();
    const slugId = useId();
    const formId = useId();
    useAutoFocus(nameId, open);
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [colour, setColour] = useState<string>(DEFAULT_FOLDER_COLOUR);
    const [error, setError] = useState('');
    const [nameError, setNameError] = useState<string | undefined>(undefined);
    const [slugError, setSlugError] = useState<string | undefined>(undefined);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        setName(folder?.name ?? '');
        setSlug(folder?.slug ?? '');
        setColour(folder?.color ?? DEFAULT_FOLDER_COLOUR);
        setError('');
        setNameError(undefined);
        setSlugError(undefined);
    }, [open, folder]);

    const close = () => {
        if (!saving) onClose();
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const trimmed = name.trim();
        setNameError(undefined);
        setSlugError(undefined);
        setError('');
        if (trimmed === '') {
            setNameError(t('folder_name_error'));
            setError(t('folder_name_error'));

            return;
        }

        const linkName = slugify(slug);
        setSaving(true);
        try {
            if (mode === 'create') {
                await createFolder({
                    name: trimmed,
                    slug: linkName === '' ? null : linkName,
                    color: colour,
                    parent_id: parentId,
                });
                onSaved(t('folder_created_toast', { name: trimmed }));
            } else if (folder !== null) {
                await updateFolder(folder.id, {
                    name: trimmed,
                    slug: linkName === '' ? null : linkName,
                    color: colour,
                });
                onSaved(t('folder_updated_toast', { name: trimmed }));
            }
        } catch (cause) {
            const fields = validationErrors(cause);
            setNameError(fields.name);
            setSlugError(fields.slug);
            setError(Object.keys(fields).length > 0 ? Object.values(fields).join(' ') : describeApiError(cause));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={close}
            title={mode === 'create' ? t('folder_create_title') : t('folder_edit_title')}
            preventExternalClose={saving}
            hideCloseIcon={saving}
        >
            <form id={formId} onSubmit={(event) => void submit(event)} className='plasma-folder-form'>
                <div className='plasma-field'>
                    <Label htmlFor={nameId}>{t('folder_name')}</Label>
                    <Input
                        id={nameId}
                        value={name}
                        maxLength={100}
                        autoComplete='off'
                        disabled={saving}
                        aria-invalid={nameError !== undefined}
                        aria-describedby={nameError === undefined ? undefined : `${nameId}-error`}
                        onChange={(event) => setName(event.currentTarget.value)}
                    />
                    {nameError !== undefined && (
                        <p id={`${nameId}-error`} className='plasma-field-error'>
                            {nameError}
                        </p>
                    )}
                </div>
                <div className='plasma-field'>
                    <Label htmlFor={slugId}>{t('folder_slug')}</Label>
                    <Input
                        id={slugId}
                        value={slug}
                        placeholder={t('folder_slug_placeholder')}
                        maxLength={100}
                        autoComplete='off'
                        spellCheck={false}
                        disabled={saving}
                        aria-invalid={slugError !== undefined}
                        aria-describedby={`${slugId}-help${slugError === undefined ? '' : ` ${slugId}-error`}`}
                        onChange={(event) => setSlug(event.currentTarget.value)}
                    />
                    <p id={`${slugId}-help`} className='plasma-field-help'>
                        {t('folder_slug_help')}
                    </p>
                    {slugError !== undefined && (
                        <p id={`${slugId}-error`} className='plasma-field-error'>
                            {slugError}
                        </p>
                    )}
                </div>
                <fieldset className='plasma-field plasma-folder-colours'>
                    <legend className='plasma-field-label'>{t('folder_colour')}</legend>
                    <div className='plasma-swatches'>
                        {FOLDER_COLOURS.map((value) => (
                            <button
                                key={value}
                                type='button'
                                className='plasma-swatch'
                                style={{ backgroundColor: value }}
                                aria-label={t('folder_swatch_aria', { value })}
                                aria-pressed={colour.toLowerCase() === value}
                                disabled={saving}
                                onClick={() => setColour(value)}
                            />
                        ))}
                    </div>
                    {mode === 'edit' && (
                        <label className='plasma-colour-custom'>
                            <span>{t('folder_custom_colour')}</span>
                            <input
                                type='color'
                                value={/^#[0-9a-f]{6}$/i.test(colour) ? colour : DEFAULT_FOLDER_COLOUR}
                                aria-label={t('folder_custom_colour_aria')}
                                disabled={saving}
                                onChange={(event) => setColour(event.currentTarget.value)}
                            />
                        </label>
                    )}
                </fieldset>
                {error !== '' && (
                    <p role='alert' className='plasma-form-error'>
                        {error}
                    </p>
                )}
            </form>
            <Dialog.Footer>
                <Button.Text type='button' onClick={close} disabled={saving}>
                    {t('cancel')}
                </Button.Text>
                <Button type='submit' form={formId} isLoading={saving}>
                    {mode === 'create' ? t('folder_create_submit') : t('save')}
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
}
