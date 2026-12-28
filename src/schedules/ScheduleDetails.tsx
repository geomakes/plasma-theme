import { useState } from 'react';
import { PanelLink, useCurrentServer } from '@pterodactyl/sdk';
import { type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ScheduleCronCells } from './CronCells';
import { ScheduleRunTime } from './RunTime';
import ScheduleDialog from './ScheduleDialog';
import { scheduleStatusClass, scheduleStatusKey } from './scheduleStatus';
import { cn } from '../ui/cn';

const QUIET_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-primary/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:border-dark-primary/50';

const DANGER_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm border border-light-error/40 bg-light-error/10 px-md font-label text-label-md text-light-error transition-colors duration-state-change ease-state-change hover:bg-light-error/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-error/40 dark:bg-dark-error/10 dark:text-dark-error dark:hover:bg-dark-error/20';

const BACK_LINK =
    'inline-flex w-fit items-center gap-xs font-label text-label-sm text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface';

const STATUS_PILL =
    'inline-flex items-center rounded-full border px-sm py-1 font-label text-label-sm uppercase tracking-wide';

const CHECKBOX =
    'size-4 shrink-0 cursor-pointer accent-light-primary disabled:cursor-not-allowed disabled:opacity-50 dark:accent-dark-primary';

/** The schedule detail header, cron and actions while the page model loads. */
export function ScheduleDetailsLoading() {
    const { t } = useT('schedules');

    return (
        <div className='flex flex-col gap-lg'>
            <div className='flex flex-col gap-sm border-b border-light-outline pb-md dark:border-dark-outline'>
                <span className='h-4 w-32 animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high' />
                <span className='h-8 w-64 animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high' />
                <span className='h-4 w-80 max-w-full animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high' />
            </div>
            <span className='sr-only' role='status'>
                {t('loading')}
            </span>
            <div className='grid grid-cols-5 gap-md'>
                {[0, 1, 2, 3, 4].map((index) => (
                    <span
                        key={index}
                        className='h-14 animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high'
                    />
                ))}
            </div>
        </div>
    );
}

/**
 * `server.schedule`: the schedule detail header. It shows the real name, state, last and next run,
 * the cron fields and the schedule's actions: edit (the shared dialog), the active switch, run now
 * and delete. The active switch calls the model's update with the current values; delete asks for
 * confirmation and the model returns to the list on success.
 */
export default function ScheduleDetails({ model, className }: ViewProps<'server.schedule'>) {
    const { t } = useT('schedules');
    const server = useCurrentServer();
    const [editOpen, setEditOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deletePending, setDeletePending] = useState(false);
    const [toggling, setToggling] = useState(false);
    const { schedule, actions } = model;
    const tasksLabel = model.taskCount === 1 ? t('task_count_one') : t('task_count_many', { count: model.taskCount });
    const backDestination =
        server === undefined
            ? null
            : ({ to: '/server/$id/schedules', params: { id: server.attributes.identifier } } as const);

    const toggleActive = async (checked: boolean) => {
        if (toggling || !model.canUpdate) return;

        setToggling(true);
        try {
            await actions.update({ ...model.values, enabled: checked });
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setToggling(false);
        }
    };

    const runNow = async () => {
        try {
            await actions.run();
        } catch {
            // The model has already reported the rejection with a toast.
        }
    };

    const confirmDelete = async () => {
        if (deletePending) return;

        setDeletePending(true);
        try {
            const removed = await actions.remove();
            if (removed) setDeleting(false);
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setDeletePending(false);
        }
    };

    return (
        <div className={cn('flex flex-col gap-lg', className)}>
            <header className='flex flex-col gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
                {backDestination !== null && (
                    <PanelLink destination={backDestination} className={BACK_LINK}>
                        <Icon name='arrow_back' className='text-body-md' />
                        {t('back_to_list')}
                    </PanelLink>
                )}

                <div className='flex flex-wrap items-start justify-between gap-md'>
                    <div className='flex min-w-0 flex-col gap-xs'>
                        <div className='flex flex-wrap items-center gap-sm'>
                            <h1 className='break-words font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                                {schedule.name}
                            </h1>
                            <span className={cn(STATUS_PILL, scheduleStatusClass(schedule))}>
                                {t(scheduleStatusKey(schedule))}
                            </span>
                        </div>
                        <div className='flex flex-wrap items-center gap-x-sm gap-y-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            <span>
                                {t('last_run')} <ScheduleRunTime at={schedule.lastRunAt} empty={t('never')} />
                            </span>
                            <span aria-hidden='true'>·</span>
                            <span>
                                {t('next_run')} <ScheduleRunTime at={schedule.nextRunAt} empty={t('not_scheduled')} />
                            </span>
                            <span aria-hidden='true'>·</span>
                            <span>{tasksLabel}</span>
                            {schedule.onlyWhenOnline && (
                                <>
                                    <span aria-hidden='true'>·</span>
                                    <span>{t('only_when_online')}</span>
                                </>
                            )}
                        </div>
                    </div>

                    <div className='flex flex-wrap items-center gap-sm'>
                        {model.canUpdate && (
                            <>
                                <label className='inline-flex h-9 cursor-pointer items-center gap-sm rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-md text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface'>
                                    <input
                                        type='checkbox'
                                        role='switch'
                                        checked={schedule.active}
                                        disabled={toggling || schedule.processing}
                                        aria-label={t('enabled_label')}
                                        onChange={(event) => void toggleActive(event.currentTarget.checked)}
                                        className={CHECKBOX}
                                    />
                                    {t('active_toggle')}
                                </label>
                                <button type='button' onClick={() => setEditOpen(true)} className={QUIET_BUTTON}>
                                    <Icon name='edit' className='text-body-md' />
                                    {t('edit_action')}
                                </button>
                                {model.taskCount > 0 && (
                                    <button
                                        type='button'
                                        onClick={() => void runNow()}
                                        disabled={model.running || schedule.processing}
                                        aria-busy={model.running}
                                        className={QUIET_BUTTON}
                                    >
                                        <Icon name='play_arrow' className='text-body-md' />
                                        {model.running ? t('running') : t('run_now')}
                                    </button>
                                )}
                            </>
                        )}
                        {model.canDelete && (
                            <button
                                type='button'
                                onClick={() => setDeleting(true)}
                                disabled={model.deleting}
                                className={DANGER_BUTTON}
                            >
                                <Icon name='delete' className='text-body-md' />
                                {t('delete_action')}
                            </button>
                        )}
                    </div>
                </div>
            </header>

            <ScheduleCronCells cron={schedule.cron} />

            {editOpen && (
                <ScheduleDialog
                    values={model.values}
                    editing
                    onClose={() => setEditOpen(false)}
                    onSubmit={actions.update}
                />
            )}

            {deleting && (
                <ConfirmDialog
                    open
                    onClose={() => {
                        if (!deletePending) setDeleting(false);
                    }}
                    title={t('delete_title', { name: schedule.name })}
                    description={t('delete_description')}
                    confirmLabel={deletePending ? t('deleting') : t('delete_confirm')}
                    cancelLabel={t('cancel')}
                    tone='danger'
                    pending={deletePending || model.deleting}
                    onConfirm={() => void confirmDelete()}
                />
            )}
        </div>
    );
}
