import { useEffect, useState } from 'react';
import { toast } from '@pterodactyl/sdk';
import { type ServerAllocationItem, type ServerAllocationsModel, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CopyButton } from '../ui/CopyButton';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { cn } from '../ui/cn';

const PRIMARY_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

const QUIET_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-primary/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:border-dark-primary/50';

const ICON_BUTTON =
    'inline-flex h-9 w-9 items-center justify-center rounded-sm border border-light-outline bg-light-surface-container-high text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-error disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant dark:hover:text-dark-error';

const CARD =
    'flex flex-wrap items-center justify-between gap-lg rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container';

const FIELD_INPUT =
    'h-9 w-full rounded-sm border border-light-outline bg-light-surface px-md font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';

const FIELD_LABEL =
    'font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant';

const ADDRESS_VALUE = 'font-mono text-title-md text-light-on-surface dark:text-dark-on-surface';

function allocationLabel(allocation: ServerAllocationItem): string {
    return `${allocation.address}:${allocation.port}`;
}

/** The allocations list and page header while the page model loads: real heading, skeleton rows. */
export function AllocationsLoading() {
    const { t } = useT('network');

    return (
        <>
            <header className='flex flex-col gap-xs border-b border-light-outline pb-md dark:border-dark-outline'>
                <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                    {t('title')}
                </h1>
                <Skeleton className='h-5 w-72' />
            </header>
            <SkeletonGroup label={t('loading')} className='flex flex-col gap-md'>
                {[0, 1, 2].map((index) => (
                    <div key={index} className={cn(CARD, 'pointer-events-none')}>
                        <div className='flex items-center gap-lg'>
                            <Skeleton className='h-11 w-11 rounded' />
                            <Skeleton className='h-10 w-40' />
                            <Skeleton className='h-10 w-20' />
                        </div>
                        <Skeleton className='h-9 w-64 rounded-sm' />
                        <Skeleton className='h-9 w-32 rounded-sm' />
                    </div>
                ))}
            </SkeletonGroup>
        </>
    );
}

function NotesField({
    model,
    allocation,
}: {
    readonly model: ServerAllocationsModel;
    readonly allocation: ServerAllocationItem;
}) {
    const { t } = useT('network');
    const persisted = allocation.notes ?? '';
    const [notes, setNotes] = useState(persisted);
    const [saving, setSaving] = useState(false);
    const address = allocationLabel(allocation);

    useEffect(() => {
        setNotes(persisted);
    }, [persisted, allocation.id]);

    if (!model.permissions.update) {
        return (
            <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {persisted === '' ? t('no_notes') : persisted}
            </p>
        );
    }

    const save = async () => {
        if (saving) return;
        const next = notes.trim();
        if (next === persisted.trim()) return;

        setSaving(true);
        try {
            await model.actions.setNotes(allocation.id, next);
            toast.success(t('notes_saved'));
        } catch {
            // The model has already reported the rejection with a toast; show the stored value again.
            setNotes(persisted);
        } finally {
            setSaving(false);
        }
    };

    return (
        <input
            type='text'
            value={notes}
            aria-label={t('notes_aria', { address })}
            placeholder={t('notes_placeholder')}
            aria-busy={saving}
            disabled={saving}
            onChange={(event) => setNotes(event.currentTarget.value)}
            onBlur={() => void save()}
            onKeyDown={(event) => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    event.currentTarget.blur();
                }
            }}
            className={FIELD_INPUT}
        />
    );
}

function AllocationCard({
    model,
    allocation,
    pendingPrimary,
    onPrimary,
    onRemove,
}: {
    readonly model: ServerAllocationsModel;
    readonly allocation: ServerAllocationItem;
    readonly pendingPrimary: number | null;
    readonly onPrimary: () => void;
    readonly onRemove: () => void;
}) {
    const { t } = useT('network');
    const address = allocationLabel(allocation);
    const hostname = allocation.alias ?? allocation.ip;
    const settingPrimary = pendingPrimary === allocation.id;

    return (
        <article className={CARD}>
            <div className='flex flex-wrap items-center gap-lg'>
                <div
                    className='flex h-11 w-11 shrink-0 items-center justify-center rounded bg-light-primary/15 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary-text'
                    aria-hidden='true'
                >
                    <Icon name='router' className='text-title-md' />
                </div>
                <div className='min-w-0'>
                    <div className={FIELD_LABEL}>{t('hostname')}</div>
                    <div className={cn(ADDRESS_VALUE, 'break-all')}>{hostname}</div>
                    {allocation.alias !== null && (
                        <div className='break-all font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {allocation.ip}
                        </div>
                    )}
                </div>
                <div>
                    <div className={FIELD_LABEL}>{t('port')}</div>
                    <div className={cn(ADDRESS_VALUE, 'tabular-nums')}>{allocation.port}</div>
                </div>
            </div>

            <div className='min-w-[220px] max-w-md flex-1'>
                <NotesField model={model} allocation={allocation} />
            </div>

            <div className='flex flex-wrap items-center gap-sm'>
                {allocation.primary ? (
                    <span className='rounded-full border border-light-primary/35 bg-light-primary/15 px-md py-1 font-label text-label-sm text-light-primary dark:border-dark-primary/40 dark:bg-dark-primary/20 dark:text-dark-primary-text'>
                        {t('primary')}
                    </span>
                ) : (
                    model.permissions.update && (
                        <button
                            type='button'
                            onClick={onPrimary}
                            disabled={settingPrimary}
                            aria-busy={settingPrimary}
                            aria-label={t('set_primary_aria', { address })}
                            className={QUIET_BUTTON}
                        >
                            {settingPrimary ? t('setting_primary') : t('set_primary')}
                        </button>
                    )
                )}
                <CopyButton
                    text={address}
                    label={address}
                    ariaLabel={t('copy_aria', { address })}
                    copiedMessage={t('copied', { address })}
                    failedMessage={t('copy_failed', { address })}
                    className='border border-light-outline bg-light-surface-container-high text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant'
                />
                {!allocation.primary && model.permissions.delete && (
                    <button
                        type='button'
                        onClick={onRemove}
                        aria-label={t('remove_aria', { address })}
                        title={t('remove_aria', { address })}
                        className={ICON_BUTTON}
                    >
                        <Icon name='delete' className='text-body-md' />
                    </button>
                )}
            </div>
        </article>
    );
}

/**
 * `server.allocations`: the Stitch network screen. Each allocation shows its hostname, port and
 * notes; notes save when the field loses focus. Setting a primary, adding an allocation from the
 * node and removing a non-primary one are the model's actions, and removing asks first.
 */
export default function Allocations({ model, className }: ViewProps<'server.allocations'>) {
    const { t } = useT('network');
    const [creating, setCreating] = useState(false);
    const [pendingPrimary, setPendingPrimary] = useState<number | null>(null);
    const [removing, setRemoving] = useState<ServerAllocationItem | null>(null);
    const [removePending, setRemovePending] = useState(false);

    if (model.loading) {
        return (
            <div className={cn('flex flex-col gap-lg', className)}>
                <AllocationsLoading />
            </div>
        );
    }

    const count = model.allocations.length;

    const create = async () => {
        if (creating) return;
        setCreating(true);
        try {
            await model.actions.create();
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setCreating(false);
        }
    };

    const setPrimary = async (allocation: ServerAllocationItem) => {
        if (pendingPrimary !== null) return;
        setPendingPrimary(allocation.id);
        try {
            await model.actions.setPrimary(allocation.id);
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setPendingPrimary(null);
        }
    };

    const confirmRemove = async () => {
        if (removing === null || removePending) return;
        setRemovePending(true);
        try {
            await model.actions.remove(removing.id);
            setRemoving(null);
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setRemovePending(false);
        }
    };

    return (
        <div className={cn('flex flex-col gap-lg', className)}>
            <header className='flex flex-wrap items-center justify-between gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
                <div className='flex flex-col gap-xs'>
                    <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                        {t('title')}
                    </h1>
                    {model.limit > 0 ? (
                        <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {t('usage_prefix')}{' '}
                            <span className='font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface'>
                                {t('usage_count', { used: count, limit: model.limit })}
                            </span>{' '}
                            {t('usage_suffix')}
                        </p>
                    ) : (
                        <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {t('unmanaged')}
                        </p>
                    )}
                </div>
                {model.canCreate && (
                    <button
                        type='button'
                        onClick={() => void create()}
                        disabled={creating}
                        aria-busy={creating}
                        className={PRIMARY_BUTTON}
                    >
                        <Icon name='add' className='text-title-md' />
                        {creating ? t('creating') : t('new')}
                    </button>
                )}
            </header>

            {count === 0 ? (
                <section className='flex flex-col items-center justify-center gap-sm rounded-lg border border-dashed border-light-outline bg-light-surface-container/40 px-xl py-2xl text-center dark:border-dark-outline dark:bg-dark-surface-container/40'>
                    <Icon
                        name='router'
                        className='text-headline-lg text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    />
                    <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t('empty_title')}
                    </h2>
                    <p className='max-w-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('empty_description')}
                    </p>
                    {model.canCreate && (
                        <button
                            type='button'
                            onClick={() => void create()}
                            disabled={creating}
                            className={cn(PRIMARY_BUTTON, 'mt-sm')}
                        >
                            <Icon name='add' className='text-title-md' />
                            {creating ? t('creating') : t('new')}
                        </button>
                    )}
                </section>
            ) : (
                <section aria-label={t('list_label')} className='flex flex-col gap-md'>
                    {model.allocations.map((allocation) => (
                        <AllocationCard
                            key={allocation.id}
                            model={model}
                            allocation={allocation}
                            pendingPrimary={pendingPrimary}
                            onPrimary={() => void setPrimary(allocation)}
                            onRemove={() => setRemoving(allocation)}
                        />
                    ))}
                </section>
            )}

            {removing !== null && (
                <ConfirmDialog
                    open
                    onClose={() => {
                        if (!removePending) setRemoving(null);
                    }}
                    title={t('remove_title', { address: allocationLabel(removing) })}
                    description={t('remove_description', { address: allocationLabel(removing) })}
                    confirmLabel={removePending ? t('removing') : t('remove_confirm')}
                    cancelLabel={t('cancel')}
                    tone='danger'
                    pending={removePending}
                    onConfirm={() => void confirmRemove()}
                />
            )}
        </div>
    );
}
