import { useId, useState } from 'react';
import { PanelLink } from '@pterodactyl/sdk';
import { type ScheduleListModel, type ScheduleSummary, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { ScheduleCronCells } from './CronCells';
import { CronGuideCard } from './CronGuide';
import { ScheduleRunTime } from './RunTime';
import ScheduleDialog from './ScheduleDialog';
import { scheduleStatusClass, scheduleStatusKey } from './scheduleStatus';
import { cn } from '../ui/cn';

const PRIMARY_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

const CARD =
    'flex flex-wrap items-center justify-between gap-lg rounded-lg border border-light-outline bg-light-surface-container p-lg transition-colors duration-state-change ease-state-change hover:border-light-primary/40 dark:border-dark-outline dark:bg-dark-surface-container dark:hover:border-dark-primary/40';

const EDIT_LINK =
    'inline-flex h-8 w-8 items-center justify-center rounded-sm bg-light-surface-container-high text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-light-outline hover:text-light-on-surface dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant dark:hover:bg-dark-outline dark:hover:text-dark-on-surface';

const STATUS_PILL =
    'inline-flex items-center rounded-full border px-sm py-1 font-label text-label-sm uppercase tracking-wide';

/** The schedules list and page header while the page model loads: real heading, skeleton rows. */
export function SchedulesLoading() {
    const { t } = useT('schedules');

    return (
        <>
            <header className='flex flex-col gap-xs border-b border-light-outline pb-md dark:border-dark-outline'>
                <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                    {t('title')}
                </h1>
                <Skeleton className='h-5 w-80' />
            </header>
            <Skeleton className='h-12 w-full rounded-lg' />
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
                        <Skeleton className='h-12 w-72 rounded-sm' />
                        <Skeleton className='h-7 w-28 rounded-full' />
                    </div>
                ))}
            </SkeletonGroup>
        </>
    );
}

function ScheduleRow({ model, schedule }: { readonly model: ScheduleListModel; readonly schedule: ScheduleSummary }) {
    const { t } = useT('schedules');
    const destination = {
        to: '/server/$id/schedules/$scheduleId',
        params: { id: model.serverId, scheduleId: String(schedule.id) },
    } as const;

    return (
        <article className={CARD}>
            <div className='flex min-w-0 items-center gap-md'>
                <div
                    className='flex h-10 w-10 shrink-0 items-center justify-center rounded bg-light-primary/15 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary-text'
                    aria-hidden='true'
                >
                    <Icon name='event_repeat' className='text-title-md' />
                </div>
                <div className='min-w-0'>
                    <h2 className='break-words font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        <PanelLink
                            destination={destination}
                            className='rounded-sm transition-colors duration-state-change ease-state-change hover:text-light-primary dark:hover:text-dark-primary-text'
                        >
                            {schedule.name}
                        </PanelLink>
                    </h2>
                    <div className='mt-xs flex flex-wrap items-center gap-x-sm gap-y-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        <span>
                            {t('last_run')} <ScheduleRunTime at={schedule.lastRunAt} empty={t('never')} />
                        </span>
                        <span aria-hidden='true'>·</span>
                        <span>
                            {t('next_run')} <ScheduleRunTime at={schedule.nextRunAt} empty={t('not_scheduled')} />
                        </span>
                        {schedule.onlyWhenOnline && (
                            <>
                                <span aria-hidden='true'>·</span>
                                <span>{t('only_when_online')}</span>
                            </>
                        )}
                    </div>
                </div>
            </div>

            <ScheduleCronCells cron={schedule.cron} />

            <div className='flex items-center gap-sm'>
                <span className={cn(STATUS_PILL, scheduleStatusClass(schedule))}>{t(scheduleStatusKey(schedule))}</span>
                {model.canUpdate && (
                    <PanelLink
                        destination={destination}
                        aria-label={t('edit_aria', { name: schedule.name })}
                        className={EDIT_LINK}
                    >
                        <Icon name='edit' className='text-body-md' />
                    </PanelLink>
                )}
            </div>
        </article>
    );
}

/**
 * `server.schedules`: the Stitch schedules page. Every row shows the real name, cron fields, last
 * and next run and the active/processing state; the guide explains the cron tokens. Creating uses
 * the engine's model defaults, and the edit link opens the detail page because the list model
 * exposes no update action — the detail header owns edit, run, the active switch and delete.
 */
export default function ScheduleList({ model, className }: ViewProps<'server.schedules'>) {
    const { t } = useT('schedules');
    const [creating, setCreating] = useState(false);
    const headingId = useId();

    if (model.loading) {
        return (
            <div className={cn('flex flex-col gap-lg', className)}>
                <SchedulesLoading />
            </div>
        );
    }

    return (
        <div className={cn('flex flex-col gap-lg', className)}>
            <header className='flex flex-wrap items-center justify-between gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
                <div className='flex flex-col gap-xs'>
                    <h1
                        id={headingId}
                        className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'
                    >
                        {t('title')}
                    </h1>
                    <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('subtitle')}
                    </p>
                </div>
                {model.canCreate && (
                    <button type='button' onClick={() => setCreating(true)} className={PRIMARY_BUTTON}>
                        <Icon name='add' className='text-title-md' />
                        {t('new')}
                    </button>
                )}
            </header>

            <CronGuideCard />

            {model.schedules.length === 0 ? (
                <section className='flex flex-col items-center justify-center gap-sm rounded-lg border border-dashed border-light-outline bg-light-surface-container/40 px-xl py-2xl text-center dark:border-dark-outline dark:bg-dark-surface-container/40'>
                    <Icon
                        name='event_repeat'
                        className='text-headline-lg text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    />
                    <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t('empty_title')}
                    </h2>
                    <p className='max-w-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('empty_description')}
                    </p>
                    {model.canCreate && (
                        <button type='button' onClick={() => setCreating(true)} className={cn(PRIMARY_BUTTON, 'mt-sm')}>
                            <Icon name='add' className='text-title-md' />
                            {t('new')}
                        </button>
                    )}
                </section>
            ) : (
                <section aria-label={t('list_label')} className='flex flex-col gap-md'>
                    {model.schedules.map((schedule) => (
                        <ScheduleRow key={schedule.id} model={model} schedule={schedule} />
                    ))}
                </section>
            )}

            {creating && (
                <ScheduleDialog
                    values={model.defaults}
                    editing={false}
                    onClose={() => setCreating(false)}
                    onSubmit={model.create}
                />
            )}
        </div>
    );
}
