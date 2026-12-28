import { useId, useState, type FormEvent } from 'react';
import { Dialog, bytesToString } from '@pterodactyl/sdk';
import { type BackupListModel, type BackupSummary, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { usePlasmaSettings } from '../core/themeSettings';
import { Icon } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { useLiveBackups } from './useLiveBackups';
import { fullDateTime, relativeTime } from './backupTime';
import { useAutoFocus } from '../ui/focus';
import { cn } from '../ui/cn';

const PRIMARY_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

const QUIET_BUTTON =
    'inline-flex h-8 items-center gap-xs rounded-sm border border-light-outline bg-light-surface px-md font-label text-label-sm text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high';

const BULK_BUTTON =
    'inline-flex h-8 items-center gap-xs rounded-sm border border-light-outline bg-light-surface px-md font-label text-label-md transition-colors duration-state-change ease-state-change disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface';

const ICON_BUTTON =
    'inline-flex h-8 w-8 items-center justify-center rounded-sm border border-light-outline bg-light-surface text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-on-surface disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface';

const CARD =
    'flex flex-wrap items-center justify-between gap-md rounded-md border border-light-outline bg-light-surface-container px-lg py-md transition-colors duration-state-change ease-state-change hover:border-light-on-surface-variant/30 dark:border-dark-outline dark:bg-dark-surface-container dark:hover:border-dark-on-surface-variant/30';

const FIELD_INPUT =
    'h-10 w-full rounded-sm border border-light-outline bg-light-surface px-md font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';

const TEXTAREA =
    'w-full rounded-sm border border-light-outline bg-light-surface p-md font-mono text-mono-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:ring-dark-primary';

const FIELD_LABEL = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface';
const FIELD_HELP = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
const FIELD_ERROR = 'font-body text-body-sm text-light-error dark:text-dark-error';

function statusOf(backup: BackupSummary): 'in_progress' | 'failed' | 'completed' {
    if (backup.completedAt === null) return 'in_progress';
    if (!backup.successful) return 'failed';

    return 'completed';
}

/** The backups list and page header while the page model loads: real heading, skeleton rows. */
export function BackupsLoading() {
    const { t } = useT('backups');

    return (
        <>
            <header className='flex flex-col gap-xs border-b border-light-outline pb-md dark:border-dark-outline'>
                <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                    {t('title')}
                </h1>
                <Skeleton className='h-5 w-80' />
            </header>
            <SkeletonGroup label={t('loading')} className='flex flex-col gap-md'>
                {[0, 1, 2].map((index) => (
                    <div key={index} className={cn(CARD, 'pointer-events-none')}>
                        <div className='flex items-center gap-md'>
                            <Skeleton className='h-10 w-10 rounded' />
                            <div className='flex flex-col gap-xs'>
                                <Skeleton className='h-5 w-48' />
                                <Skeleton className='h-4 w-72 max-w-full' />
                            </div>
                        </div>
                        <Skeleton className='h-9 w-40 rounded-sm' />
                    </div>
                ))}
            </SkeletonGroup>
        </>
    );
}

/**
 * The theme's "Always Ignored Backup Paths" (`ignored_backup_paths`) are added to whatever the user
 * typed in the dialog: one pattern per line, no duplicates.
 */
function mergeIgnoredPaths(always: unknown, typed: string): string {
    const base = String(always ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
    const extra = typed
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '' && !base.includes(line));

    return [...base, ...extra].join('\n');
}

function CreateBackupDialog({
    model,
    onCreated,
    onClose,
}: {
    readonly model: BackupListModel;
    readonly onCreated: () => void;
    readonly onClose: () => void;
}) {
    const { t } = useT('backups');
    const settings = usePlasmaSettings();
    const nameId = useId();
    const nameErrorId = `${nameId}-error`;
    const ignoredId = useId();
    const lockId = useId();
    const formId = useId();
    useAutoFocus(nameId);
    const [name, setName] = useState('');
    const [ignored, setIgnored] = useState('');
    const [isLocked, setIsLocked] = useState(false);
    const [nameError, setNameError] = useState<string | undefined>(undefined);
    const [submitting, setSubmitting] = useState(false);

    const close = () => {
        if (!submitting) onClose();
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submitting) return;

        const nextName = name.trim();
        if (model.validateName(nextName) !== undefined) {
            setNameError(t('name_invalid'));

            return;
        }

        setSubmitting(true);
        try {
            const saved = await model.actions.create({
                name: nextName,
                ignored: mergeIgnoredPaths(settings.ignored_backup_paths, ignored),
                isLocked: model.permissions.delete && isLocked,
            });
            if (saved) {
                onCreated();
                onClose();
            }
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog
            open
            onClose={close}
            title={t('create_title')}
            preventExternalClose={submitting}
            hideCloseIcon={submitting}
        >
            <form id={formId} onSubmit={(event) => void submit(event)} className='flex flex-col gap-md' noValidate>
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={nameId} className={FIELD_LABEL}>
                        {t('name_label')}
                    </label>
                    <input
                        id={nameId}
                        type='text'
                        value={name}
                        autoComplete='off'
                        disabled={submitting}
                        maxLength={191}
                        placeholder={t('name_placeholder')}
                        aria-invalid={nameError === undefined ? undefined : true}
                        aria-describedby={nameError === undefined ? undefined : nameErrorId}
                        onChange={(event) => {
                            setName(event.currentTarget.value);
                            if (nameError !== undefined) setNameError(undefined);
                        }}
                        className={FIELD_INPUT}
                    />
                    {nameError !== undefined ? (
                        <p id={nameErrorId} className={FIELD_ERROR}>
                            {nameError}
                        </p>
                    ) : (
                        <p className={FIELD_HELP}>{t('name_description')}</p>
                    )}
                </div>
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={ignoredId} className={FIELD_LABEL}>
                        {t('ignored_label')}
                    </label>
                    <textarea
                        id={ignoredId}
                        rows={3}
                        value={ignored}
                        disabled={submitting}
                        placeholder={t('ignored_placeholder')}
                        aria-describedby={`${ignoredId}-help`}
                        onChange={(event) => setIgnored(event.currentTarget.value)}
                        className={TEXTAREA}
                    />
                    <p id={`${ignoredId}-help`} className={FIELD_HELP}>
                        {t('ignored_description')}
                    </p>
                </div>
                {model.permissions.delete && (
                    <div className='flex items-start justify-between gap-sm rounded-sm border border-light-outline bg-light-surface-container-high/50 p-sm dark:border-dark-outline dark:bg-dark-surface-container-high/50'>
                        <label htmlFor={lockId} className='flex cursor-pointer flex-col gap-xs'>
                            <span className={FIELD_LABEL}>{t('lock_label')}</span>
                            <span className={FIELD_HELP}>{t('lock_description')}</span>
                        </label>
                        <input
                            id={lockId}
                            type='checkbox'
                            checked={isLocked}
                            disabled={submitting}
                            onChange={(event) => setIsLocked(event.currentTarget.checked)}
                            className='mt-0.5 size-4 shrink-0 cursor-pointer accent-light-primary dark:accent-dark-primary'
                        />
                    </div>
                )}
            </form>
            <Dialog.Footer>
                <div className='flex flex-wrap items-center justify-end gap-sm'>
                    <button type='button' onClick={close} disabled={submitting} className={QUIET_BUTTON}>
                        {t('cancel')}
                    </button>
                    <button
                        type='submit'
                        form={formId}
                        disabled={submitting}
                        aria-busy={submitting}
                        className={PRIMARY_BUTTON}
                    >
                        <Icon name='add' className='text-title-md' />
                        {submitting ? t('creating') : t('create_submit')}
                    </button>
                </div>
            </Dialog.Footer>
        </Dialog>
    );
}

function BackupPager({ model }: { readonly model: BackupListModel }) {
    const { t } = useT('backups');
    const { page, perPage, total, count } = model.pagination;

    if (total === 0) return null;

    const totalPages = Math.max(page, Math.ceil(total / perPage));
    const from = count === 0 ? 0 : (page - 1) * perPage + 1;
    const to = count === 0 ? 0 : from + count - 1;

    return (
        <nav aria-label={t('pagination_label')} className='flex flex-wrap items-center justify-between gap-md pt-xs'>
            {count > 0 ? (
                <p className='font-body text-body-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('pagination_showing', { from, to, total })}
                </p>
            ) : (
                <span />
            )}
            <div className='flex items-center gap-sm'>
                <button
                    type='button'
                    onClick={() => model.actions.setPage(page - 1)}
                    disabled={page <= 1}
                    aria-label={t('previous_page')}
                    className={ICON_BUTTON}
                >
                    <Icon name='chevron_left' className='text-body-md' />
                </button>
                <span className='font-label text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('pagination_page', { page, total: totalPages })}
                </span>
                <button
                    type='button'
                    onClick={() => model.actions.setPage(page + 1)}
                    disabled={page >= totalPages}
                    aria-label={t('next_page')}
                    className={ICON_BUTTON}
                >
                    <Icon name='chevron_right' className='text-body-md' />
                </button>
            </div>
        </nav>
    );
}

function BackupCard({
    model,
    backup,
    selected,
    selectable,
    onSelect,
    onRestore,
    onDelete,
    onUnlock,
    onLock,
}: {
    readonly model: BackupListModel;
    readonly backup: BackupSummary;
    readonly selected: boolean;
    /** A locked backup can never be deleted, so it cannot be selected for the batch either. */
    readonly selectable: boolean;
    readonly onSelect: () => void;
    readonly onRestore: () => void;
    readonly onDelete: () => void;
    readonly onUnlock: () => void;
    readonly onLock: () => void;
}) {
    const { t, locale } = useT('backups');
    const lockedHintId = useId();
    const status = statusOf(backup);
    const ready = status === 'completed';
    const size = ready ? bytesToString(backup.bytes) : null;
    const created = relativeTime(backup.createdAt, locale);
    const createdTitle = fullDateTime(backup.createdAt, locale);
    const { pending, permissions } = model;
    const anyPending = pending.download || pending.remove || pending.restore || pending.lock;
    const canDownload = permissions.download && ready;
    const canRestore = permissions.restore && ready;
    const canDelete = permissions.delete;
    const canLock = permissions.delete && ready;
    const statusTone =
        status === 'completed'
            ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            : status === 'failed'
              ? 'text-light-error dark:text-dark-primary-text'
              : 'text-light-warning dark:text-dark-warning';
    // Stitch row icon: completed → cloud_done, locked → lock, in progress → sync, failed → error_outline.
    const tileIcon = backup.locked
        ? 'lock'
        : status === 'failed'
          ? 'error_outline'
          : status === 'completed'
            ? 'cloud_done'
            : 'sync';

    return (
        <article className={cn(CARD, selected && 'border-light-primary/60 dark:border-dark-primary/60')}>
            <div className='flex min-w-0 items-center gap-md'>
                <input
                    type='checkbox'
                    checked={selected}
                    disabled={!selectable}
                    onChange={onSelect}
                    aria-label={t('select_aria', { name: backup.name })}
                    title={!selectable && backup.locked ? t('delete_locked') : undefined}
                    className='size-4 shrink-0 cursor-pointer accent-light-primary disabled:cursor-not-allowed disabled:opacity-40 dark:accent-dark-primary'
                />
                <div
                    className='flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-light-surface-container-high text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant'
                    aria-hidden='true'
                >
                    <Icon name={tileIcon} className='text-title-md' />
                </div>
                <div className='flex min-w-0 flex-col gap-xs'>
                    <div className='flex flex-wrap items-baseline gap-sm'>
                        <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                            {backup.name}
                        </h2>
                        {size !== null && (
                            <span className='font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                {size}
                            </span>
                        )}
                    </div>
                    <span className='truncate font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {backup.checksum ?? t('no_checksum')}
                    </span>
                </div>
            </div>

            <div className='flex items-center gap-lg'>
                <div className='flex flex-col gap-xs text-right'>
                    <time
                        dateTime={backup.createdAt}
                        title={createdTitle}
                        className='font-body text-body-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    >
                        {created ?? createdTitle}
                    </time>
                    <span className={'font-label text-label-sm tracking-wider uppercase ' + statusTone}>
                        {t(
                            status === 'completed'
                                ? 'status_completed'
                                : status === 'failed'
                                  ? 'status_failed'
                                  : 'status_in_progress'
                        )}
                    </span>
                </div>
                <div className='flex items-center gap-xs'>
                    {canDownload && (
                        <button
                            type='button'
                            onClick={() => void model.actions.download(backup.uuid).catch(() => {})}
                            disabled={anyPending}
                            aria-label={t('download_aria', { name: backup.name })}
                            title={t('download_aria', { name: backup.name })}
                            className={ICON_BUTTON}
                        >
                            <Icon name='download' className='text-body-md' />
                        </button>
                    )}
                    {canRestore && (
                        <button
                            type='button'
                            onClick={onRestore}
                            disabled={anyPending}
                            aria-label={t('restore_aria', { name: backup.name })}
                            title={t('restore_aria', { name: backup.name })}
                            className={ICON_BUTTON}
                        >
                            <Icon name='restore' className='text-body-md' />
                        </button>
                    )}
                    {canLock && (
                        <button
                            type='button'
                            onClick={backup.locked ? onUnlock : onLock}
                            disabled={anyPending}
                            aria-label={t(backup.locked ? 'unlock_aria' : 'lock_aria', { name: backup.name })}
                            title={t(backup.locked ? 'unlock_aria' : 'lock_aria', { name: backup.name })}
                            className={ICON_BUTTON}
                        >
                            <Icon name={backup.locked ? 'lock' : 'lock_open'} className='text-body-md' />
                        </button>
                    )}
                    {canDelete && (
                        <>
                            {backup.locked && (
                                <span id={lockedHintId} className='sr-only'>
                                    {t('delete_locked')}
                                </span>
                            )}
                            <button
                                type='button'
                                onClick={onDelete}
                                disabled={anyPending || backup.locked}
                                aria-label={t('delete_aria', { name: backup.name })}
                                aria-describedby={backup.locked ? lockedHintId : undefined}
                                title={backup.locked ? t('delete_locked') : t('delete_aria', { name: backup.name })}
                                className={cn(ICON_BUTTON, 'hover:text-light-error dark:hover:text-dark-error')}
                            >
                                <Icon name='delete_outline' className='text-body-md' />
                            </button>
                        </>
                    )}
                </div>
            </div>
        </article>
    );
}

/**
 * `server.backups`: the Stitch backups page. It lists the real name, size, checksum, created time
 * and state, and the header counts against the server's limit. Create, download, restore, delete
 * and the lock toggle are the model's actions; delete and restore ask for the backup name first,
 * and a locked backup cannot be deleted until it is unlocked.
 */
export default function Backups({ model, className }: ViewProps<'server.backups'>) {
    const { t } = useT('backups');
    const expectBackup = useLiveBackups(model);
    const [createOpen, setCreateOpen] = useState(false);
    const [restoring, setRestoring] = useState<BackupSummary | null>(null);
    const [truncate, setTruncate] = useState(false);
    const [deleting, setDeleting] = useState<BackupSummary | null>(null);
    const [unlocking, setUnlocking] = useState<BackupSummary | null>(null);
    const [restorePending, setRestorePending] = useState(false);
    const [deletePending, setDeletePending] = useState(false);
    const [unlockPending, setUnlockPending] = useState(false);
    const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
    const [bulkOpen, setBulkOpen] = useState(false);
    const [bulkPending, setBulkPending] = useState(false);
    const truncateId = useId();
    const truncateHelpId = useId();

    const canCreate = model.permissions.create && model.limit > 0 && model.count < model.limit;
    const pastEnd = model.backups.length === 0 && model.pagination.total > 0;

    // Only unlocked backups with delete permission can be selected: a locked backup is never deleted.
    const selectable = model.permissions.delete ? model.backups.filter((backup) => !backup.locked) : [];
    const chosen = model.backups.filter(
        (backup) => selected.has(backup.uuid) && !backup.locked && model.permissions.delete
    );
    const allChosen = selectable.length > 0 && selectable.every((backup) => selected.has(backup.uuid));

    const toggleSelected = (uuid: string) => {
        setSelected((current) => {
            const next = new Set(current);
            if (next.has(uuid)) next.delete(uuid);
            else next.add(uuid);

            return next;
        });
    };

    const selectAll = () => setSelected(new Set(selectable.map((backup) => backup.uuid)));
    const clearSelection = () => setSelected(new Set());

    const confirmBulkDelete = async () => {
        if (bulkPending || chosen.length === 0) return;
        setBulkPending(true);
        const failed = new Set<string>();
        for (const backup of chosen) {
            try {
                const removed = await model.actions.remove(backup.uuid);
                if (!removed) failed.add(backup.uuid);
            } catch {
                failed.add(backup.uuid);
            }
        }
        setBulkPending(false);
        setBulkOpen(false);
        setSelected(failed);
    };

    const openRestore = (backup: BackupSummary) => {
        setTruncate(false);
        setRestoring(backup);
    };

    const confirmRestore = async () => {
        if (restoring === null || restorePending) return;
        setRestorePending(true);
        try {
            const restored = await model.actions.restore(restoring.uuid, truncate);
            if (restored) setRestoring(null);
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setRestorePending(false);
        }
    };

    const confirmDelete = async () => {
        if (deleting === null || deletePending) return;
        setDeletePending(true);
        try {
            const removed = await model.actions.remove(deleting.uuid);
            if (removed) setDeleting(null);
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setDeletePending(false);
        }
    };

    const unlock = async () => {
        if (unlocking === null || unlockPending) return;
        setUnlockPending(true);
        try {
            const unlocked = await model.actions.toggleLock(unlocking.uuid);
            if (unlocked) setUnlocking(null);
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setUnlockPending(false);
        }
    };

    const lock = async (backup: BackupSummary) => {
        try {
            await model.actions.toggleLock(backup.uuid);
        } catch {
            // The model has already reported the rejection with a toast.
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
                                {t('usage_count', { used: model.count, limit: model.limit })}
                            </span>{' '}
                            {t('usage_suffix')}
                        </p>
                    ) : (
                        <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {t('usage_limit_zero')}
                        </p>
                    )}
                </div>
                {canCreate && (
                    <button type='button' onClick={() => setCreateOpen(true)} className={PRIMARY_BUTTON}>
                        <Icon name='add' className='text-title-md' />
                        {t('create')}
                    </button>
                )}
            </header>

            {model.backups.length === 0 ? (
                <section className='flex flex-col items-center justify-center gap-sm rounded-lg border border-dashed border-light-outline bg-light-surface-container/40 px-xl py-2xl text-center dark:border-dark-outline dark:bg-dark-surface-container/40'>
                    <Icon
                        name='cloud_upload'
                        className='text-headline-lg text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    />
                    <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t(pastEnd ? 'empty_page_title' : 'empty_title')}
                    </h2>
                    <p className='max-w-md font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t(
                            pastEnd
                                ? 'empty_page_description'
                                : model.limit === 0
                                  ? 'empty_limit_zero'
                                  : 'empty_description'
                        )}
                    </p>
                    {pastEnd ? (
                        <button
                            type='button'
                            onClick={() => model.actions.setPage(1)}
                            className={cn(QUIET_BUTTON, 'mt-sm')}
                        >
                            <Icon name='arrow_back' className='text-body-md' />
                            {t('first_page')}
                        </button>
                    ) : (
                        canCreate && (
                            <button
                                type='button'
                                onClick={() => setCreateOpen(true)}
                                className={cn(PRIMARY_BUTTON, 'mt-sm')}
                            >
                                <Icon name='add' className='text-title-md' />
                                {t('create')}
                            </button>
                        )
                    )}
                </section>
            ) : (
                <>
                    <div
                        role='region'
                        aria-label={t('selection_label')}
                        className='flex flex-wrap items-center justify-between gap-md rounded-md border border-light-outline bg-light-surface-container px-lg py-sm dark:border-dark-outline dark:bg-dark-surface-container'
                    >
                        <span className='font-label text-label-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {t('selection_count', { count: chosen.length })}
                        </span>
                        <div className='flex flex-wrap items-center gap-xs'>
                            <button
                                type='button'
                                onClick={selectAll}
                                disabled={selectable.length === 0 || allChosen || bulkPending}
                                className={
                                    BULK_BUTTON +
                                    ' text-light-on-surface hover:bg-light-surface-container-high dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high'
                                }
                            >
                                <Icon name='check' className='text-body-md' />
                                {t('select_all')}
                            </button>
                            <button
                                type='button'
                                onClick={() => setBulkOpen(true)}
                                disabled={chosen.length === 0 || bulkPending}
                                className={
                                    BULK_BUTTON +
                                    ' text-light-error hover:border-light-error/50 dark:text-dark-primary-text dark:hover:border-dark-error/50'
                                }
                            >
                                <Icon name='delete_outline' className='text-body-md' />
                                {t('delete_selected')}
                            </button>
                            <button
                                type='button'
                                onClick={clearSelection}
                                disabled={chosen.length === 0 || bulkPending}
                                className={
                                    BULK_BUTTON +
                                    ' text-light-on-surface-variant hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                                }
                            >
                                {t('clear_selection')}
                            </button>
                        </div>
                    </div>
                    <section aria-label={t('list_label')} className='flex flex-col gap-sm'>
                        {model.backups.map((backup) => (
                            <BackupCard
                                key={backup.uuid}
                                model={model}
                                backup={backup}
                                selected={selected.has(backup.uuid) && !backup.locked}
                                selectable={model.permissions.delete && !backup.locked}
                                onSelect={() => toggleSelected(backup.uuid)}
                                onRestore={() => openRestore(backup)}
                                onDelete={() => setDeleting(backup)}
                                onUnlock={() => setUnlocking(backup)}
                                onLock={() => void lock(backup)}
                            />
                        ))}
                    </section>
                </>
            )}

            <BackupPager model={model} />

            {createOpen && (
                <CreateBackupDialog model={model} onCreated={expectBackup} onClose={() => setCreateOpen(false)} />
            )}

            {restoring !== null && (
                <ConfirmDialog
                    open
                    onClose={() => {
                        if (!restorePending) setRestoring(null);
                    }}
                    title={t('restore_title', { name: restoring.name })}
                    description={t('restore_description')}
                    confirmLabel={restorePending ? t('restoring') : t('restore_confirm')}
                    cancelLabel={t('cancel')}
                    tone='danger'
                    pending={restorePending || model.pending.restore}
                    onConfirm={() => void confirmRestore()}
                    requiredText={restoring.name}
                    requiredTextPrompt={t('restore_typed_prompt', { name: restoring.name })}
                    requiredTextLabel={t('required_label')}
                    copyButton={{
                        ariaLabel: t('copy_name_aria'),
                        copiedMessage: t('copy_name_copied'),
                        failedMessage: t('copy_name_failed'),
                    }}
                >
                    <label
                        htmlFor={truncateId}
                        aria-label={t('restore_truncate')}
                        className='flex cursor-pointer items-start gap-sm rounded-sm border border-light-outline bg-light-surface-container-high/50 p-sm dark:border-dark-outline dark:bg-dark-surface-container-high/50'
                    >
                        <input
                            id={truncateId}
                            type='checkbox'
                            checked={truncate}
                            disabled={restorePending}
                            aria-describedby={truncateHelpId}
                            onChange={(event) => setTruncate(event.currentTarget.checked)}
                            className='mt-0.5 size-4 shrink-0 cursor-pointer accent-light-primary dark:accent-dark-primary'
                        />
                        <span className='flex flex-col gap-xs'>
                            <span className={FIELD_LABEL}>{t('restore_truncate')}</span>
                            <span id={truncateHelpId} className={FIELD_HELP}>
                                {t('restore_truncate_description')}
                            </span>
                        </span>
                    </label>
                </ConfirmDialog>
            )}

            {unlocking !== null && (
                <ConfirmDialog
                    open
                    onClose={() => {
                        if (!unlockPending) setUnlocking(null);
                    }}
                    title={t('unlock_title', { name: unlocking.name })}
                    description={t('unlock_description')}
                    confirmLabel={unlockPending ? t('unlocking') : t('unlock_confirm')}
                    cancelLabel={t('cancel')}
                    tone='warning'
                    pending={unlockPending || model.pending.lock}
                    onConfirm={() => void unlock()}
                />
            )}

            {bulkOpen && (
                <ConfirmDialog
                    open
                    onClose={() => {
                        if (!bulkPending) setBulkOpen(false);
                    }}
                    title={t(chosen.length === 1 ? 'bulk_delete_title_one' : 'bulk_delete_title', {
                        count: chosen.length,
                    })}
                    description={t('bulk_delete_description')}
                    confirmLabel={
                        bulkPending
                            ? t('bulk_deleting')
                            : t(chosen.length === 1 ? 'bulk_delete_confirm_one' : 'bulk_delete_confirm', {
                                  count: chosen.length,
                              })
                    }
                    cancelLabel={t('cancel')}
                    tone='danger'
                    pending={bulkPending}
                    onConfirm={() => void confirmBulkDelete()}
                />
            )}

            {deleting !== null && (
                <ConfirmDialog
                    open
                    onClose={() => {
                        if (!deletePending) setDeleting(null);
                    }}
                    title={t('delete_title', { name: deleting.name })}
                    description={t('delete_description', { name: deleting.name })}
                    confirmLabel={deletePending ? t('deleting') : t('delete_confirm')}
                    cancelLabel={t('cancel')}
                    tone='danger'
                    pending={deletePending || model.pending.remove}
                    onConfirm={() => void confirmDelete()}
                    requiredText={deleting.name}
                    requiredTextPrompt={t('delete_typed_prompt', { name: deleting.name })}
                    requiredTextLabel={t('required_label')}
                    copyButton={{
                        ariaLabel: t('copy_name_aria'),
                        copiedMessage: t('copy_name_copied'),
                        failedMessage: t('copy_name_failed'),
                    }}
                />
            )}
        </div>
    );
}
