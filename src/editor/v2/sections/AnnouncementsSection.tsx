import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from '@pterodactyl/sdk';
import { describeApiError } from '../../../core/api/request';
import { announcementIcon, announcementType, type AnnouncementType } from '../../../overview/announcementIcons';
import { ConfirmDialog } from '../../../ui/ConfirmDialog';
import {
    deleteAnnouncement,
    fetchAnnouncementTargets,
    fetchAnnouncements,
    updateAnnouncement,
    type AnnouncementData,
} from '../../editorApi';
import AnnouncementDialog, { type AnnouncementDialogState } from './announcements/AnnouncementDialog';
import {
    ANNOUNCEMENT_QUERY_KEY,
    TARGETS_QUERY_KEY,
    TYPE_OPTIONS,
    VARIATION_OPTIONS,
    expiryText,
    optionText,
    targetSummary,
} from './announcements/announcementModel';
import type { SectionProps } from '../types';
import { cn } from '../../../ui/cn';
import { publishSavedChange } from '../../../core/liveSettings';

const PRIMARY_BUTTON =
    'inline-flex h-9 shrink-0 items-center justify-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';
const ROW_BUTTON =
    'inline-flex h-8 shrink-0 items-center gap-xs rounded-sm px-sm font-label text-label-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface disabled:cursor-not-allowed disabled:opacity-50 dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface';
const EDIT_BUTTON =
    'inline-flex h-8 shrink-0 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-sm text-light-on-surface transition-colors hover:border-light-primary/50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:border-dark-primary/50';
const DANGER_BUTTON =
    'inline-flex h-8 shrink-0 items-center gap-xs rounded-sm px-sm font-label text-label-sm text-light-on-surface-variant transition-colors hover:bg-light-error/10 hover:text-light-error disabled:cursor-not-allowed disabled:opacity-50 dark:text-dark-on-surface-variant dark:hover:bg-dark-error/10 dark:hover:text-dark-error';
const CARD =
    'flex flex-col gap-md rounded-md border border-light-outline bg-light-surface p-md dark:border-dark-outline dark:bg-dark-surface';

const TYPE_TILE: Record<AnnouncementType, string> = {
    info: 'border-light-primary/30 bg-light-primary/15 text-light-primary dark:border-dark-primary/30 dark:bg-dark-primary/15 dark:text-dark-primary-text',
    success:
        'border-light-success/30 bg-light-success/15 text-light-success dark:border-dark-success/30 dark:bg-dark-success/15 dark:text-dark-success',
    warning:
        'border-light-warning/30 bg-light-warning/15 text-light-warning dark:border-dark-warning/30 dark:bg-dark-warning/15 dark:text-dark-warning',
    error: 'border-light-error/30 bg-light-error/15 text-light-error dark:border-dark-error/30 dark:bg-dark-error/15 dark:text-dark-error',
};

const TYPE_TEXT: Record<AnnouncementType, string> = {
    info: 'text-light-primary dark:text-dark-primary-text',
    success: 'text-light-success dark:text-dark-success',
    warning: 'text-light-warning dark:text-dark-warning',
    error: 'text-light-error dark:text-dark-error',
};

/*
 * `cn()` is tailwind-merge: it reads our `text-label-*` size classes as colours and drops them next
 * to `text-light-*`/`dark:text-*`, leaving the labels at the inherited 16px. These two recipes keep
 * the Stitch size (label-sm, 11px) and are applied as plain class strings.
 */
function enabledPillClass(enabled: boolean): string {
    return enabled
        ? 'rounded-sm px-sm py-0.5 font-label text-label-sm bg-light-success/10 text-light-success dark:bg-dark-success/10 dark:text-dark-success'
        : 'rounded-sm px-sm py-0.5 font-label text-label-sm bg-light-surface-container-high text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant';
}

function typeTextClass(type: AnnouncementType): string {
    return `font-label text-label-sm ${TYPE_TEXT[type]}`;
}

/**
 * Announcements — the Stitch screen: the list of notices with their state, type, style, targets and
 * expiry, plus the New/Edit modal and the delete confirmation. Changes save immediately through the
 * extension's announcement endpoints. The right-hand preview follows the list and the live modal
 * draft (see `announcements/AnnouncementPreview`).
 */
export default function AnnouncementsSection({ search }: SectionProps) {
    const queryClient = useQueryClient();
    const list = useQuery({
        queryKey: ANNOUNCEMENT_QUERY_KEY,
        queryFn: ({ signal }) => fetchAnnouncements(signal),
    });
    const targets = useQuery({
        queryKey: TARGETS_QUERY_KEY,
        queryFn: ({ signal }) => fetchAnnouncementTargets(signal),
    });
    const [form, setForm] = useState<AnnouncementDialogState | null>(null);
    const [removing, setRemoving] = useState<AnnouncementData | null>(null);
    const term = search.trim().toLowerCase();
    const all = list.data ?? [];
    const visible =
        term === ''
            ? all
            : all.filter((item) =>
                  [item.title ?? '', item.text ?? '', item.type, item.placement, item.variation, item.icon ?? '']
                      .join(' ')
                      .toLowerCase()
                      .includes(term)
              );
    const refresh = () => {
        publishSavedChange({ content: true });

        return queryClient.invalidateQueries({ queryKey: ANNOUNCEMENT_QUERY_KEY });
    };

    const toggle = useMutation({
        mutationFn: (item: AnnouncementData) => updateAnnouncement(item.id, { enabled: !item.enabled }),
        onSuccess: (saved) => {
            toast.success(saved.enabled ? 'Announcement enabled.' : 'Announcement disabled.');
            void refresh();
        },
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const remove = useMutation({
        mutationFn: (id: number) => deleteAnnouncement(id),
        onSuccess: () => {
            toast.success('Announcement deleted.');
            setRemoving(null);
            void refresh();
        },
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const newButton = (
        <button type='button' onClick={() => setForm({ mode: 'new' })} className={PRIMARY_BUTTON}>
            <Plus className='size-4' aria-hidden />
            <span>New announcement</span>
        </button>
    );

    return (
        <div className='flex flex-col gap-lg p-lg' data-plasma-announcements=''>
            <section className='flex flex-col gap-lg rounded-md border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'>
                <div className='flex flex-col gap-sm'>
                    <div className='flex flex-col gap-xs'>
                        <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                            Announcements
                        </h2>
                        <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            Notices shown above server content or in the top bar. Changes are saved as you add, edit or
                            remove them.
                        </p>
                    </div>
                    <div className='flex justify-end pt-xs'>{newButton}</div>
                </div>

                <div className='flex flex-col gap-md border-t border-light-outline pt-lg dark:border-dark-outline'>
                    {list.isPending ? (
                        <div
                            className='flex flex-col gap-md'
                            role='status'
                            aria-label='Loading announcements'
                            aria-busy='true'
                        >
                            {[0, 1, 2].map((index) => (
                                <div key={index} className={CARD}>
                                    <div className='flex items-start gap-md'>
                                        <span className='plasma-skeleton size-10 shrink-0 rounded-sm' />
                                        <div className='flex flex-1 flex-col gap-xs'>
                                            <span className='plasma-skeleton h-4 w-40 rounded-sm' />
                                            <span className='plasma-skeleton h-3 w-72 max-w-full rounded-sm' />
                                            <span className='plasma-skeleton h-3 w-56 max-w-full rounded-sm' />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : list.isError ? (
                        <div
                            role='alert'
                            className='flex flex-col items-start gap-sm rounded-md border border-light-error/40 bg-light-error/10 p-md dark:border-dark-error/40 dark:bg-dark-error/10'
                        >
                            <p className='font-body text-body-sm text-light-error dark:text-dark-error'>
                                {describeApiError(list.error)}
                            </p>
                            <button
                                type='button'
                                onClick={() => void list.refetch()}
                                disabled={list.isFetching}
                                className={EDIT_BUTTON}
                            >
                                Try again
                            </button>
                        </div>
                    ) : all.length === 0 ? (
                        <div className='flex flex-col items-center gap-sm rounded-md border border-dashed border-light-outline p-lg text-center dark:border-dark-outline'>
                            <span className='flex h-10 w-10 items-center justify-center rounded-sm border border-light-primary/30 bg-light-primary/15 text-light-primary dark:border-dark-primary/30 dark:bg-dark-primary/15 dark:text-dark-primary'>
                                <Megaphone className='size-4' aria-hidden />
                            </span>
                            <h3 className='font-label text-label-lg text-light-on-surface dark:text-dark-on-surface'>
                                No announcements yet
                            </h3>
                            <p className='max-w-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                Announcements sit above server content or in the top bar. Target every server or a few
                                nodes and eggs.
                            </p>
                            {newButton}
                        </div>
                    ) : visible.length === 0 ? (
                        <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            No announcements match “{search.trim()}”.
                        </p>
                    ) : (
                        <ul aria-label='Announcements' className='flex flex-col gap-md'>
                            {visible.map((item) => {
                                const Glyph = announcementIcon(item.icon, item.type);
                                const type = announcementType(item.type);
                                const name = item.title?.trim() || 'Untitled announcement';

                                return (
                                    <li key={item.id}>
                                        <article className={CARD}>
                                            <div className='flex items-start gap-md'>
                                                <span
                                                    className={cn(
                                                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border',
                                                        TYPE_TILE[type]
                                                    )}
                                                    aria-hidden
                                                >
                                                    <Glyph className='size-4' />
                                                </span>
                                                <div className='flex min-w-0 flex-1 flex-col gap-xs'>
                                                    <div className='flex flex-wrap items-center justify-between gap-sm'>
                                                        <h3 className='font-label text-label-lg text-light-on-surface dark:text-dark-on-surface'>
                                                            {name}
                                                        </h3>
                                                        <div className='flex items-center gap-sm'>
                                                            <span className={enabledPillClass(item.enabled)}>
                                                                {item.enabled ? 'Enabled' : 'Disabled'}
                                                            </span>
                                                            <span className={typeTextClass(type)}>
                                                                {optionText(TYPE_OPTIONS, item.type)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    {item.text !== null && item.text.trim() !== '' && (
                                                        <p className='font-body text-body-sm text-light-on-surface dark:text-dark-on-surface'>
                                                            {item.text}
                                                        </p>
                                                    )}
                                                    <span className='font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                                        {optionText(VARIATION_OPTIONS, item.variation)} ·{' '}
                                                        {targetSummary(item.node_ids, item.egg_ids)} ·{' '}
                                                        {expiryText(item.is_permanent, item.expires_at)}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className='flex items-center justify-end gap-sm border-t border-light-outline/60 pt-sm dark:border-dark-outline/60'>
                                                <button
                                                    type='button'
                                                    disabled={toggle.isPending}
                                                    onClick={() => toggle.mutate(item)}
                                                    aria-label={`${item.enabled ? 'Disable' : 'Enable'} ${name}`}
                                                    className={ROW_BUTTON}
                                                >
                                                    {item.enabled ? (
                                                        <EyeOff className='size-4' aria-hidden />
                                                    ) : (
                                                        <Eye className='size-4' aria-hidden />
                                                    )}
                                                    <span>{item.enabled ? 'Disable' : 'Enable'}</span>
                                                </button>
                                                <button
                                                    type='button'
                                                    onClick={() => setForm({ mode: 'edit', item })}
                                                    aria-label={`Edit ${name}`}
                                                    className={EDIT_BUTTON}
                                                >
                                                    <Pencil className='size-4' aria-hidden />
                                                    <span>Edit</span>
                                                </button>
                                                <button
                                                    type='button'
                                                    onClick={() => setRemoving(item)}
                                                    aria-label={`Delete ${name}`}
                                                    className={DANGER_BUTTON}
                                                >
                                                    <Trash2 className='size-4' aria-hidden />
                                                    <span>Delete</span>
                                                </button>
                                            </div>
                                        </article>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </section>

            {form !== null && (
                <AnnouncementDialog
                    key={form.mode === 'new' ? 'new' : `edit-${form.item.id}`}
                    state={form}
                    targets={targets.data}
                    targetsError={targets.isError ? describeApiError(targets.error) : null}
                    onClose={() => setForm(null)}
                    onSaved={() => void refresh()}
                />
            )}

            <ConfirmDialog
                open={removing !== null}
                onClose={() => {
                    if (!remove.isPending) setRemoving(null);
                }}
                title={
                    removing === null
                        ? 'Delete announcement?'
                        : `Delete ${removing.title?.trim() || 'this announcement'}?`
                }
                description='The announcement disappears from every server it was shown on. This cannot be undone.'
                confirmLabel='Delete announcement'
                tone='danger'
                pending={remove.isPending}
                onConfirm={() => {
                    if (removing !== null) remove.mutate(removing.id);
                }}
            />
        </div>
    );
}
