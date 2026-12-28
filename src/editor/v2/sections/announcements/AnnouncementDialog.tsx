import { Megaphone, LoaderCircle } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { Dialog, toast } from '@pterodactyl/sdk';
import { describeApiError } from '../../../../core/api/request';
import {
    createAnnouncement,
    updateAnnouncement,
    type AnnouncementData,
    type AnnouncementInput,
    type AnnouncementTargetsData,
} from '../../../editorApi';
import { fieldElementId } from '../../../editorModel';
import { SelectSetting, TextAreaSetting, TextSetting, ToggleSetting } from '../../kit';
import { IconPickerField } from '../links/IconPickerField';
import {
    ANNOUNCEMENT_ICON_CHOICES,
    LINK_SHAPE,
    TYPE_OPTIONS,
    VARIATION_OPTIONS,
    fromLocalInput,
    toLocalInput,
} from './announcementModel';
import { setAnnouncementDraft } from './announcementPreviewStore';
import { cn } from '../../../../ui/cn';

export type AnnouncementDialogState =
    | { readonly mode: 'new' }
    | { readonly mode: 'edit'; readonly item: AnnouncementData };

export interface AnnouncementDialogProps {
    readonly state: AnnouncementDialogState;
    readonly targets: AnnouncementTargetsData | undefined;
    readonly targetsError: string | null;
    readonly onClose: () => void;
    readonly onSaved: () => void;
}

const PRIMARY_BUTTON =
    'inline-flex h-9 items-center justify-center gap-xs rounded-sm bg-light-primary px-lg font-label text-label-md text-light-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';
const QUIET_BUTTON =
    'inline-flex h-9 items-center justify-center rounded-sm px-md font-label text-label-md text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface disabled:opacity-50 dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface';
const FIELD =
    'h-10 w-full rounded-sm border border-light-outline bg-light-surface px-md font-body text-body-sm text-light-on-surface transition-colors focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:focus:border-dark-primary dark:focus:ring-dark-primary';
const FIELD_LABEL = 'font-label text-label-sm text-light-on-surface dark:text-dark-on-surface';
const FIELD_HELP = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';

function DatetimeField({
    fieldKey,
    label,
    value,
    onChange,
}: {
    readonly fieldKey: string;
    readonly label: string;
    readonly value: string;
    readonly onChange: (value: string) => void;
}) {
    const id = fieldElementId(fieldKey);

    return (
        <div id={id} className='flex flex-col gap-xs'>
            <label htmlFor={`${id}-input`} className={FIELD_LABEL}>
                {label}
            </label>
            <input
                id={`${id}-input`}
                type='datetime-local'
                value={value}
                onChange={(event) => onChange(event.currentTarget.value)}
                className={FIELD}
            />
        </div>
    );
}

function TargetPicker({
    legend,
    allText,
    items,
    selected,
    onToggle,
}: {
    readonly legend: string;
    readonly allText: string;
    readonly items: readonly { readonly id: number; readonly name: string; readonly detail: string }[];
    readonly selected: readonly number[] | null;
    readonly onToggle: (id: number) => void;
}) {
    const chosen = selected ?? [];

    return (
        <fieldset className='flex flex-col gap-sm'>
            <legend className='flex flex-col'>
                <span className={FIELD_LABEL}>{legend}</span>
                <span className={FIELD_HELP}>{chosen.length === 0 ? allText : `${chosen.length} selected.`}</span>
            </legend>
            {items.length === 0 ? (
                <p className={FIELD_HELP}>There are no {legend.toLowerCase()} configured yet.</p>
            ) : (
                <div className='grid grid-cols-1 gap-sm md:grid-cols-2'>
                    {items.map((item) => (
                        <label
                            key={item.id}
                            className='flex cursor-pointer items-center gap-md rounded-sm border border-light-outline bg-light-surface p-md transition-colors hover:border-light-primary/40 dark:border-dark-outline dark:bg-dark-surface dark:hover:border-dark-primary/40'
                        >
                            <input
                                type='checkbox'
                                className='h-4 w-4 shrink-0 cursor-pointer rounded-sm border-light-outline accent-light-primary dark:border-dark-outline dark:accent-dark-primary'
                                checked={chosen.includes(item.id)}
                                onChange={() => onToggle(item.id)}
                            />
                            <span className='flex min-w-0 flex-col'>
                                <span className='truncate font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                                    {item.name}
                                </span>
                                {item.detail !== '' && (
                                    <span className='truncate font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                        {item.detail}
                                    </span>
                                )}
                            </span>
                        </label>
                    ))}
                </div>
            )}
        </fieldset>
    );
}

/**
 * Create/edit an announcement (the Stitch "New announcement" modal): type, style, icon, title,
 * message, optional button, node/egg targets, permanent/expiry and enabled. The theme decides where
 * an announcement is shown (the notices block after the stats row), so there is no placement
 * choice. Every field is published to the announcement preview draft, so the preview follows the
 * form live.
 */
export default function AnnouncementDialog({
    state,
    targets,
    targetsError,
    onClose,
    onSaved,
}: AnnouncementDialogProps) {
    const existing = state.mode === 'edit' ? state.item : null;
    const [enabled, setEnabled] = useState(existing?.enabled ?? true);
    const [variation, setVariation] = useState(existing?.variation ?? 'split');
    // The dialog offers no choice of place; an announcement keeps the one it has.
    const placement = existing?.placement ?? 'above-content';
    const [type, setType] = useState(existing?.type ?? 'info');
    const [icon, setIcon] = useState(existing?.icon ?? 'bullhorn');
    const [title, setTitle] = useState(existing?.title ?? '');
    const [text, setText] = useState(existing?.text ?? '');
    const [buttonLabel, setButtonLabel] = useState(existing?.button_label ?? '');
    const [buttonLink, setButtonLink] = useState(existing?.button_link ?? '');
    const [nodeIds, setNodeIds] = useState<readonly number[] | null>(existing?.node_ids ?? null);
    const [eggIds, setEggIds] = useState<readonly number[] | null>(existing?.egg_ids ?? null);
    const [isPermanent, setIsPermanent] = useState(existing?.is_permanent ?? true);
    const [expiresAt, setExpiresAt] = useState(toLocalInput(existing?.expires_at ?? null));
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const formId = useId();

    // The dialog is the live preview's source of truth: publish every field, clear it on unmount.
    useEffect(() => {
        setAnnouncementDraft({
            id: existing?.id ?? null,
            enabled,
            type,
            placement,
            variation,
            icon,
            title,
            text,
            buttonLabel,
            buttonLink,
        });
    }, [existing, enabled, type, placement, variation, icon, title, text, buttonLabel, buttonLink]);

    useEffect(
        () => () => {
            setAnnouncementDraft(null);
        },
        []
    );

    const close = () => {
        if (!saving) onClose();
    };

    const toggleTarget = (kind: 'node' | 'egg', id: number) => {
        const setter = kind === 'node' ? setNodeIds : setEggIds;
        const current = (kind === 'node' ? nodeIds : eggIds) ?? [];
        const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
        setter(next.length === 0 ? null : next);
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError('');
        if (title.trim() === '' && text.trim() === '') {
            setError('Enter a title or an announcement message.');
            return;
        }
        if (buttonLabel.trim() !== '' && buttonLink.trim() === '') {
            setError('Enter the button link, or clear the button label.');
            return;
        }
        if (buttonLink.trim() !== '' && !LINK_SHAPE.test(buttonLink.trim())) {
            setError('The button link must be a path such as /store or an http(s) URL.');
            return;
        }
        if (!isPermanent && expiresAt.trim() === '') {
            setError('Choose an expiry date and time, or turn on Permanent.');
            return;
        }

        const input: AnnouncementInput = {
            enabled,
            variation,
            placement,
            type,
            icon,
            title: title.trim() === '' ? null : title.trim(),
            text: text.trim() === '' ? null : text.trim(),
            button_label: buttonLabel.trim() === '' ? null : buttonLabel.trim(),
            button_link: buttonLink.trim() === '' ? null : buttonLink.trim(),
            node_ids: nodeIds,
            egg_ids: eggIds,
            is_permanent: isPermanent,
            expires_at: isPermanent ? null : fromLocalInput(expiresAt),
        };

        setSaving(true);
        try {
            if (existing === null) {
                await createAnnouncement(input);
                toast.success('Announcement created.');
            } else {
                await updateAnnouncement(existing.id, input);
                toast.success('Announcement updated.');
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
            title={existing === null ? 'New announcement' : 'Edit announcement'}
            description='Shown above server content or in the top bar. Targets limit who sees it.'
            preventExternalClose={saving}
            hideCloseIcon={saving}
        >
            <form id={formId} onSubmit={(event) => void submit(event)} className='flex flex-col gap-md'>
                <div className='grid grid-cols-1 gap-md md:grid-cols-2'>
                    <SelectSetting
                        fieldKey='announcement_type'
                        label='Type'
                        value={type}
                        onChange={setType}
                        options={TYPE_OPTIONS}
                    />
                    <SelectSetting
                        fieldKey='announcement_variation'
                        label='Style'
                        value={variation}
                        onChange={setVariation}
                        options={VARIATION_OPTIONS}
                    />
                    <IconPickerField
                        fieldKey='announcement_icon'
                        label='Icon'
                        help='The glyph shown beside the announcement.'
                        value={icon}
                        onChange={setIcon}
                        choices={ANNOUNCEMENT_ICON_CHOICES}
                        fallbackIcon={Megaphone}
                        allowCustom
                    />
                </div>

                <TextSetting
                    fieldKey='announcement_title'
                    label='Title'
                    value={title}
                    onChange={setTitle}
                    maxLength={255}
                    placeholder='Optional heading'
                />
                <TextAreaSetting
                    fieldKey='announcement_text'
                    label='Message'
                    value={text}
                    onChange={setText}
                    rows={3}
                    placeholder='Write the announcement message...'
                />
                <div className='grid grid-cols-1 gap-md md:grid-cols-2'>
                    <TextSetting
                        fieldKey='announcement_button_label'
                        label='Button label'
                        value={buttonLabel}
                        onChange={setButtonLabel}
                        maxLength={255}
                        placeholder='Optional'
                    />
                    <TextSetting
                        fieldKey='announcement_button_link'
                        label='Button link'
                        value={buttonLink}
                        onChange={setButtonLink}
                        maxLength={500}
                        placeholder='/store or https://...'
                    />
                </div>

                {targetsError !== null ? (
                    <p
                        role='alert'
                        className='rounded-sm border border-light-error/40 bg-light-error/10 px-sm py-xs font-body text-body-sm text-light-error dark:border-dark-error/40 dark:bg-dark-error/10 dark:text-dark-error'
                    >
                        Could not load nodes and eggs: {targetsError}
                    </p>
                ) : targets === undefined ? (
                    <p className={FIELD_HELP}>Loading nodes and eggs…</p>
                ) : (
                    <>
                        <TargetPicker
                            legend='Nodes'
                            allText='Targeting every node. Leave every box unchecked to keep it that way.'
                            items={targets.nodes.map((node) => ({ id: node.id, name: node.name, detail: node.fqdn }))}
                            selected={nodeIds}
                            onToggle={(id) => toggleTarget('node', id)}
                        />
                        <TargetPicker
                            legend='Eggs'
                            allText='Targeting every egg. Leave every box unchecked to keep it that way.'
                            items={targets.eggs.map((egg) => ({
                                id: egg.id,
                                name: egg.name,
                                detail: egg.tags.join(', '),
                            }))}
                            selected={eggIds}
                            onToggle={(id) => toggleTarget('egg', id)}
                        />
                    </>
                )}

                <ToggleSetting
                    fieldKey='announcement_permanent'
                    label='Permanent announcement'
                    help='Never expires. Turn off to choose an end date and time.'
                    checked={isPermanent}
                    onChange={(value) => {
                        setIsPermanent(value);
                        if (value) setExpiresAt('');
                    }}
                />
                {!isPermanent && (
                    <DatetimeField
                        fieldKey='announcement_expires_at'
                        label='Expires at'
                        value={expiresAt}
                        onChange={setExpiresAt}
                    />
                )}
                <ToggleSetting
                    fieldKey='announcement_enabled'
                    label='Enabled'
                    help='Show this announcement right away. A disabled announcement stays in this list.'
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
                <button type='button' className={QUIET_BUTTON} onClick={close} disabled={saving}>
                    Cancel
                </button>
                <button type='submit' form={formId} className={PRIMARY_BUTTON} disabled={saving}>
                    {saving && <LoaderCircle className={cn('size-4 animate-spin')} aria-hidden />}
                    {existing === null ? 'Create announcement' : 'Save announcement'}
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}
