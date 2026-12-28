import { FolderOpen, Link2, LoaderCircle } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Dialog, toast } from '@pterodactyl/sdk';
import { describeApiError } from '../../../../core/api/request';
import { createLink, updateLink, type AdminLink, type LinkFields, type LinkScope } from '../../../editorApi';
import { SelectSetting, TextSetting, ToggleSetting } from '../../kit';
import { IconPickerField } from './IconPickerField';
import { LINK_ICON_CHOICES, LINK_SHAPE, PERMISSION_OPTIONS } from './linkModel';
import { OUTLINE_BUTTON, PRIMARY_BUTTON } from './buttonStyles';

export type LinkDialogState =
    | {
          readonly mode: 'create';
          readonly scope: LinkScope;
          readonly parentId: number | null;
          readonly kind: 'link' | 'dropdown';
      }
    | { readonly mode: 'edit'; readonly link: AdminLink };

export interface LinkDialogProps {
    readonly state: LinkDialogState;
    readonly onClose: () => void;
    readonly onSaved: () => void;
}

/** Create/edit a link or a category, keeping every field the legacy dialog offered. */
export default function LinkDialog({ state, onClose, onSaved }: LinkDialogProps) {
    const existing = state.mode === 'edit' ? state.link : null;
    const kind: 'link' | 'dropdown' =
        state.mode === 'create' ? state.kind : state.link.type === 'dropdown' ? 'dropdown' : 'link';
    const [label, setLabel] = useState(existing?.label ?? '');
    const [url, setUrl] = useState(existing?.url ?? '');
    const [icon, setIcon] = useState(existing?.icon ?? '');
    const [newTab, setNewTab] = useState(existing?.new_tab ?? false);
    const [enabled, setEnabled] = useState(existing?.enabled ?? true);
    const [permission, setPermission] = useState(existing?.permission ?? '');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const formId = useId();
    const isCategory = kind === 'dropdown';

    const close = () => {
        if (!saving) onClose();
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError('');
        const cleanLabel = label.trim();
        const cleanUrl = url.trim();
        if (cleanLabel === '') {
            setError('Enter a label for the link.');
            return;
        }
        if (!isCategory && cleanUrl === '') {
            setError('Enter a URL or a path for the link.');
            return;
        }
        if (!isCategory && !LINK_SHAPE.test(cleanUrl)) {
            setError('Use a path such as /server/$id/files or an https:// URL.');
            return;
        }

        const fields: LinkFields = {
            type: kind,
            label: cleanLabel,
            url: isCategory ? '' : cleanUrl,
            icon: icon.trim() === '' ? null : icon.trim(),
            new_tab: isCategory ? false : newTab,
            enabled,
            permission: isCategory ? null : permission === '' ? null : permission,
        };
        const noun = isCategory ? 'Category' : 'Link';

        setSaving(true);
        try {
            if (state.mode === 'create') {
                if (state.parentId === null) {
                    await createLink({ ...fields, scope: state.scope, parent_id: null });
                } else {
                    await createLink({ ...fields, parent_id: state.parentId });
                }
                toast.success(`${noun} created.`);
            } else {
                await updateLink(state.link.id, fields);
                toast.success(`${noun} updated.`);
            }
            onSaved();
            onClose();
        } catch (cause) {
            const message = describeApiError(cause);
            setError(message);
            toast.error(message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            open
            onClose={close}
            title={
                existing === null
                    ? isCategory
                        ? 'Add category'
                        : 'Add link'
                    : isCategory
                      ? 'Edit category'
                      : 'Edit link'
            }
            description={
                isCategory
                    ? 'A category is a dropdown that holds its own links.'
                    : 'A link points to a path on this site or an https:// URL.'
            }
            preventExternalClose={saving}
            hideCloseIcon={saving}
        >
            <form id={formId} onSubmit={(event) => void submit(event)} className='flex flex-col gap-md'>
                <TextSetting fieldKey='link_label' label='Label' value={label} onChange={setLabel} maxLength={100} />
                {!isCategory && (
                    <TextSetting
                        fieldKey='link_url'
                        label='URL or path'
                        help='A path such as /server/$id/files, or an https:// URL.'
                        value={url}
                        onChange={setUrl}
                        maxLength={500}
                        placeholder='/server/$id'
                    />
                )}
                <IconPickerField
                    fieldKey='link_icon'
                    label='Icon'
                    help='A lucide icon name. Search the list or type any valid name.'
                    value={icon}
                    onChange={setIcon}
                    choices={LINK_ICON_CHOICES}
                    fallbackIcon={isCategory ? FolderOpen : Link2}
                    allowCustom
                    allowClear
                />
                {!isCategory && (
                    <>
                        <SelectSetting
                            fieldKey='link_permission'
                            label='Permission'
                            help='Only show this link to users with this server permission.'
                            value={permission}
                            onChange={setPermission}
                            options={PERMISSION_OPTIONS}
                        />
                        <ToggleSetting
                            fieldKey='link_new_tab'
                            label='Open in a new tab'
                            help='Open the link in a new browser tab.'
                            checked={newTab}
                            onChange={setNewTab}
                        />
                    </>
                )}
                <ToggleSetting
                    fieldKey='link_enabled'
                    label='Enabled'
                    help='Show this link in the navigation. A disabled link stays in this list.'
                    checked={enabled}
                    onChange={setEnabled}
                />
                {error !== '' && (
                    <p
                        role='alert'
                        className='rounded-sm border border-light-error/40 bg-light-error/10 px-sm py-xs font-body text-body-sm text-light-error dark:border-dark-error/40 dark:bg-dark-error/10 dark:text-dark-error'
                    >
                        {error}
                    </p>
                )}
            </form>
            <Dialog.Footer>
                <button type='button' className={OUTLINE_BUTTON} onClick={close} disabled={saving}>
                    Cancel
                </button>
                <button type='submit' form={formId} className={PRIMARY_BUTTON} disabled={saving}>
                    {saving && <LoaderCircle className='size-4 animate-spin' aria-hidden />}
                    {existing === null ? (isCategory ? 'Create category' : 'Create link') : 'Save changes'}
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}
