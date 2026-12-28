import { useMemo, useState } from 'react';
import { Avatar, Dialog, PanelLink, Translate } from '@pterodactyl/sdk';
import { type ActivityEntry, type ActivityLogModel, type ActivityScope, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { emphasizeActivityProperties } from './activityDescription';
import { formatActivityFull, formatActivityTime, groupActivityByDay } from './activityTimeline';
import { cn } from '../ui/cn';

const QUIET_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-primary/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:border-dark-primary/50';

const ICON_BUTTON =
    'inline-flex h-8 w-8 items-center justify-center rounded-sm border border-light-outline text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-primary disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-outline dark:text-dark-on-surface-variant dark:hover:text-dark-primary-text';

const SELECT =
    'h-9 rounded-sm border border-light-outline bg-light-surface-container px-md font-body text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60 dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface dark:focus:ring-dark-primary';

const DETAIL_BUTTON =
    'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high hover:text-light-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary disabled:cursor-not-allowed disabled:opacity-40 dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface dark:focus-visible:outline-dark-primary';

const METADATA_PRE =
    'max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-sm border border-light-outline bg-light-surface-container-high/60 p-md font-mono text-mono-sm leading-relaxed text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:border-dark-outline dark:bg-dark-surface-container-high/60 dark:text-dark-on-surface dark:focus-visible:ring-dark-primary';

const EMPTY_KEYS: Readonly<Record<ActivityScope, string>> = {
    account: 'empty_description_account',
    server: 'empty_description_server',
    admin: 'empty_description_admin',
};

function eventTone(event: string): string {
    if (event.includes('power.start') || event.includes('power.restart')) {
        return 'bg-light-success/15 text-light-success dark:bg-dark-success/15 dark:text-dark-success';
    }
    if (event.includes('power.stop') || event.includes('power.kill')) {
        return 'bg-light-primary/15 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary-text';
    }
    if (event.includes(':file.') || event.includes('file.')) {
        return 'bg-light-secondary/15 text-light-secondary dark:bg-dark-secondary/15 dark:text-dark-secondary';
    }

    return 'bg-light-surface-container-high text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant';
}

function eventLabel(entry: ActivityEntry, model: ActivityLogModel): string {
    for (const group of model.events) {
        const option = group.options.find((candidate) => candidate.value === entry.event);
        if (option !== undefined) return option.textLabel ?? option.label;
    }

    return entry.event;
}

/** The timeline cards while the log loads: the filter row stays, the cards are placeholders. */
export function ActivitySkeleton() {
    const { t } = useT('activity');

    return (
        <SkeletonGroup label={t('loading')} className='flex flex-col gap-lg'>
            {[0, 1].map((groupIndex) => (
                <div key={groupIndex} className='flex flex-col gap-sm'>
                    <Skeleton className='h-4 w-28' />
                    <div className='grid grid-cols-1 gap-sm xl:grid-cols-2'>
                        {[0, 1].map((cardIndex) => (
                            <div
                                key={cardIndex}
                                className='flex flex-col gap-sm rounded-lg border border-light-outline bg-light-surface-container p-md dark:border-dark-outline dark:bg-dark-surface-container'
                            >
                                <div className='flex items-center justify-between gap-sm'>
                                    <Skeleton className='h-5 w-40' />
                                    <Skeleton className='h-4 w-16' />
                                </div>
                                <Skeleton className='h-4 w-full' />
                            </div>
                        ))}
                    </div>
                </div>
            ))}
        </SkeletonGroup>
    );
}

function ActorAvatar({ entry }: { readonly entry: ActivityEntry }) {
    const { t } = useT('activity');
    const name = entry.actor?.username ?? entry.actor?.email ?? t('system_actor');

    return (
        <span
            aria-hidden='true'
            data-plasma-activity-avatar=''
            className='flex h-8 w-8 shrink-0 select-none items-center justify-center overflow-hidden rounded-full border border-light-outline bg-light-surface-container-high dark:border-dark-outline dark:bg-dark-surface-container-high'
        >
            <Avatar name={name} image={entry.actor?.avatar ?? null} className='h-full w-full' />
        </span>
    );
}

function ActivityMetadata({ entry }: { readonly entry: ActivityEntry }) {
    const { t } = useT('activity');
    const [open, setOpen] = useState(false);

    return (
        <>
            <button
                type='button'
                aria-label={t('metadata_button')}
                title={t('metadata_button')}
                aria-haspopup='dialog'
                onClick={() => setOpen(true)}
                className={DETAIL_BUTTON}
            >
                <Icon name='data_object' className='text-body-md' />
            </button>
            <Dialog
                open={open}
                onClose={() => setOpen(false)}
                title={t('metadata_title')}
                description={t('metadata_description')}
            >
                <pre
                    role='textbox'
                    aria-multiline='true'
                    aria-readonly='true'
                    aria-label={t('metadata_title')}
                    tabIndex={0}
                    className={METADATA_PRE}
                >
                    {JSON.stringify(entry.properties, null, 2)}
                </pre>
                <Dialog.Footer>
                    <button type='button' onClick={() => setOpen(false)} className={QUIET_BUTTON}>
                        {t('close')}
                    </button>
                </Dialog.Footer>
            </Dialog>
        </>
    );
}

function ActivityCard({ entry, model }: { readonly entry: ActivityEntry; readonly model: ActivityLogModel }) {
    const { t, locale } = useT('activity');
    const actor = entry.actor?.username ?? entry.actor?.email ?? t('system_actor');
    const time = formatActivityTime(entry.timestamp, locale);
    const full = formatActivityFull(entry.timestamp, locale);

    return (
        <article className='flex h-auto items-start gap-sm rounded-lg border border-light-outline bg-light-surface-container p-md dark:border-dark-outline dark:bg-dark-surface-container'>
            <ActorAvatar entry={entry} />
            <div className='flex min-w-0 flex-1 flex-col gap-xs'>
                <div className='flex flex-wrap items-start justify-between gap-sm'>
                    <div className='flex min-w-0 flex-wrap items-center gap-sm'>
                        <span
                            className='break-all font-label text-label-lg text-light-on-surface dark:text-dark-on-surface'
                            title={entry.actor?.email ?? undefined}
                        >
                            {actor}
                        </span>
                        <PanelLink
                            destination={entry.filter}
                            includeSearch
                            className={cn(
                                'max-w-full break-words rounded-sm px-sm py-0.5 font-mono text-mono-sm transition-opacity duration-state-change ease-state-change hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:focus-visible:outline-dark-primary',
                                eventTone(entry.event)
                            )}
                        >
                            {eventLabel(entry, model)}
                        </PanelLink>
                        {entry.api && (
                            <span className='rounded-sm border border-light-outline px-xs font-label text-label-sm text-light-on-surface-variant dark:border-dark-outline dark:text-dark-on-surface-variant'>
                                {t('via_api')}
                            </span>
                        )}
                        {entry.sftp && (
                            <span className='rounded-sm border border-light-outline px-xs font-label text-label-sm text-light-on-surface-variant dark:border-dark-outline dark:text-dark-on-surface-variant'>
                                {t('via_sftp')}
                            </span>
                        )}
                        {entry.userAgent !== null && (
                            <span
                                role='img'
                                title={entry.userAgent}
                                aria-label={t('user_agent_aria', { userAgent: entry.userAgent })}
                                className='inline-flex h-6 shrink-0 items-center justify-center rounded-sm border border-light-outline px-xs text-light-on-surface-variant dark:border-dark-outline dark:text-dark-on-surface-variant'
                            >
                                <Icon name='desktop_windows' className='text-body-sm' />
                            </span>
                        )}
                    </div>
                    <div className='flex shrink-0 items-center gap-xs'>
                        {entry.hasMetadata && <ActivityMetadata entry={entry} />}
                        <time
                            dateTime={entry.timestamp}
                            title={full}
                            className='shrink-0 font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        >
                            {time}
                        </time>
                    </div>
                </div>
                <p className='break-words font-body text-body-sm text-light-on-surface-variant [&_strong]:font-semibold [&_strong]:text-light-on-surface dark:text-dark-on-surface-variant dark:[&_strong]:text-dark-on-surface'>
                    <Translate
                        ns='activity'
                        i18nKey={entry.event.replace(':', '.')}
                        values={emphasizeActivityProperties(entry.properties)}
                    />
                </p>
                {entry.ip !== null && (
                    <p className='font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {entry.ip}
                    </p>
                )}
            </div>
        </article>
    );
}

function ActivityFilters({ model, filtered }: { readonly model: ActivityLogModel; readonly filtered: boolean }) {
    const { t } = useT('activity');
    const { actions } = model;

    return (
        <div className='flex flex-wrap items-center justify-end gap-sm'>
            {model.users !== null && (
                <label className='flex items-center gap-sm'>
                    <span className='sr-only'>{t('filter_user')}</span>
                    <select
                        aria-label={t('filter_user')}
                        value={model.user ?? ''}
                        onChange={(event) =>
                            actions.setUser(event.currentTarget.value === '' ? null : event.currentTarget.value)
                        }
                        className={SELECT}
                    >
                        <option value=''>{t('all_users')}</option>
                        {model.users.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.textLabel ?? option.label}
                            </option>
                        ))}
                    </select>
                </label>
            )}
            <label className='flex items-center gap-sm'>
                <span className='sr-only'>{t('filter_event')}</span>
                <select
                    aria-label={t('filter_event')}
                    value={model.event ?? ''}
                    onChange={(event) =>
                        actions.setEvent(event.currentTarget.value === '' ? null : event.currentTarget.value)
                    }
                    className={SELECT}
                >
                    <option value=''>{t('all_events')}</option>
                    {model.events.map((group, index) => (
                        <optgroup key={`${group.label}-${index}`} label={group.label}>
                            {group.options.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </optgroup>
                    ))}
                </select>
            </label>
            {filtered && (
                <button type='button' onClick={actions.clearFilters} className={QUIET_BUTTON}>
                    <Icon name='close' className='text-body-md' />
                    {t('clear_filters')}
                </button>
            )}
        </div>
    );
}

function ActivityEmpty({ model, filtered }: { readonly model: ActivityLogModel; readonly filtered: boolean }) {
    const { t } = useT('activity');

    return (
        <section className='flex flex-col items-center justify-center gap-sm rounded-lg border border-dashed border-light-outline bg-light-surface-container/40 px-xl py-2xl text-center dark:border-dark-outline dark:bg-dark-surface-container/40'>
            <Icon
                name='history'
                className='text-headline-lg text-light-on-surface-variant dark:text-dark-on-surface-variant'
            />
            <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                {filtered ? t('filtered_empty_title') : t('empty_title')}
            </h2>
            <p className='max-w-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {filtered ? t('filtered_empty_description') : t(EMPTY_KEYS[model.scope])}
            </p>
            {filtered && (
                <button type='button' onClick={model.actions.clearFilters} className={cn(QUIET_BUTTON, 'mt-sm')}>
                    <Icon name='close' className='text-body-md' />
                    {t('clear_filters')}
                </button>
            )}
        </section>
    );
}

function ActivityPager({ model }: { readonly model: ActivityLogModel }) {
    const { t } = useT('activity');
    const pagination = model.pagination;

    if (pagination === null || pagination.total === 0) return null;

    const from = pagination.count === 0 ? 0 : (pagination.currentPage - 1) * pagination.perPage + 1;
    const to = pagination.count === 0 ? 0 : from + pagination.count - 1;

    return (
        <nav
            aria-label={t('pagination_label')}
            className='flex flex-wrap items-center justify-between gap-md border-t border-light-outline pt-md dark:border-dark-outline'
        >
            {pagination.count > 0 ? (
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('showing', { from, to, total: pagination.total })}
                </p>
            ) : (
                <span />
            )}
            <div className='flex items-center gap-sm'>
                <button
                    type='button'
                    aria-label={t('previous_page')}
                    onClick={() => model.actions.setPage(pagination.currentPage - 1)}
                    disabled={pagination.currentPage <= 1 || model.loading}
                    className={ICON_BUTTON}
                >
                    <Icon name='arrow_back' className='text-body-md' />
                </button>
                <span className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('page_of', { page: pagination.currentPage, total: pagination.totalPages })}
                </span>
                <button
                    type='button'
                    aria-label={t('next_page')}
                    onClick={() => model.actions.setPage(pagination.currentPage + 1)}
                    disabled={pagination.currentPage >= pagination.totalPages || model.loading}
                    className={ICON_BUTTON}
                >
                    <Icon name='arrow_forward' className='text-body-md' />
                </button>
            </div>
        </nav>
    );
}

/**
 * `activity.log`: the shared activity timeline for every scope (server, account, admin). The
 * engine model owns the URL-persisted filters, pagination and retry; the block renders the actor
 * and event filters, the date-grouped timeline and the page controls. Each description is the
 * Panel's own `activity` translation for the entry's event, with its properties interpolated.
 */
export default function ActivityLog({ model, className }: ViewProps<'activity.log'>) {
    const { t, locale } = useT('activity');
    const filtered = model.event !== null || model.user !== null;
    const groups = useMemo(() => groupActivityByDay(model.entries, locale), [model.entries, locale]);
    const firstLoad = model.loading && model.entries.length === 0;

    return (
        <div className={cn('flex flex-col gap-lg', className)}>
            <ActivityFilters model={model} filtered={filtered} />

            {model.error !== null && (
                <div
                    role='alert'
                    className='flex flex-wrap items-center justify-between gap-md rounded-sm border border-light-error/30 bg-light-error/10 px-md py-sm dark:border-dark-error/30 dark:bg-dark-error/10'
                >
                    <p className='font-body text-body-sm text-light-error dark:text-dark-error'>{model.error}</p>
                    <button type='button' onClick={model.retry} className={QUIET_BUTTON}>
                        <Icon name='refresh' className='text-body-md' />
                        {t('retry')}
                    </button>
                </div>
            )}

            {firstLoad ? (
                <ActivitySkeleton />
            ) : model.entries.length === 0 ? (
                model.error === null ? (
                    <ActivityEmpty model={model} filtered={filtered} />
                ) : null
            ) : (
                <section aria-label={t('timeline_label')} aria-busy={model.loading} className='flex flex-col gap-lg'>
                    {groups.map((group) => (
                        <div key={group.key} className='relative flex flex-col gap-sm pl-lg'>
                            <span
                                aria-hidden='true'
                                className='absolute bottom-0 left-1.5 top-2 w-px -translate-x-1/2 bg-light-outline dark:bg-dark-outline'
                            />
                            <span
                                aria-hidden='true'
                                className='absolute left-0 top-1 z-10 h-3 w-3 rounded-full bg-light-primary ring-4 ring-light-surface dark:bg-dark-primary dark:ring-dark-surface'
                            />
                            <h2 className='font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                {group.label}
                            </h2>
                            <div className='grid grid-cols-1 gap-sm xl:grid-cols-2'>
                                {group.entries.map((entry) => (
                                    <ActivityCard key={entry.id} entry={entry} model={model} />
                                ))}
                            </div>
                        </div>
                    ))}
                </section>
            )}

            <ActivityPager model={model} />
        </div>
    );
}
