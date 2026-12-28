import { useId, useState } from 'react';
import {
    type ScheduleTask,
    type ScheduleTaskValues,
    type ScheduleTasksModel,
    type ViewProps,
} from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import TaskDialog from './TaskDialog';
import { powerSignalLabel, taskActionLabel } from './taskLabels';
import { cn } from '../ui/cn';

const PRIMARY_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

const QUIET_BUTTON =
    'inline-flex h-9 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-primary/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:border-dark-primary/50';

const ICON_BUTTON =
    'inline-flex h-8 w-8 items-center justify-center rounded-sm border border-light-outline text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-primary disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-outline dark:text-dark-on-surface-variant dark:hover:text-dark-primary-text';

const TASK_CARD =
    'flex flex-wrap items-start justify-between gap-md rounded-lg border border-light-outline bg-light-surface-container p-md dark:border-dark-outline dark:bg-dark-surface-container';

function TaskCard({
    model,
    task,
    onEdit,
    onDelete,
}: {
    readonly model: ScheduleTasksModel;
    readonly task: ScheduleTask;
    readonly onEdit: () => void;
    readonly onDelete: () => void;
}) {
    const { t } = useT('schedules');
    const sequenceLabel = t('task_sequence', { sequence: task.sequence });
    const actionLabel = taskActionLabel(task.action, t, task.action);
    const payload = task.action === 'power' ? powerSignalLabel(task.payload, t, task.payload) : task.payload;
    const showDelay = task.sequence > 1 && task.timeOffset > 0;

    return (
        <li>
            <article className={TASK_CARD} aria-label={sequenceLabel}>
                <div className='flex min-w-0 items-start gap-md'>
                    <span
                        className='flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-light-outline bg-light-surface-container-high font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant'
                        aria-hidden='true'
                    >
                        {task.sequence}
                    </span>
                    <div className='min-w-0'>
                        <div className='flex flex-wrap items-center gap-sm'>
                            <h3 className='font-label text-label-lg text-light-on-surface dark:text-dark-on-surface'>
                                {actionLabel}
                            </h3>
                            {showDelay && (
                                <span className='rounded-full border border-light-outline bg-light-surface-container-high px-sm py-0.5 font-mono text-mono-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant'>
                                    {t('task_delay', { seconds: task.timeOffset })}
                                </span>
                            )}
                        </div>
                        {payload !== '' && (
                            <code className='mt-xs block max-w-2xl break-all whitespace-pre-wrap font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                {payload}
                            </code>
                        )}
                        <p className='mt-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {t(task.continueOnFailure ? 'task_continues' : 'task_stops')}
                        </p>
                    </div>
                </div>

                {model.canUpdate && (
                    <div className='flex items-center gap-xs'>
                        <button
                            type='button'
                            onClick={onEdit}
                            disabled={model.deleting}
                            aria-label={t('edit_task_aria', { sequence: task.sequence })}
                            title={t('edit_task_aria', { sequence: task.sequence })}
                            className={ICON_BUTTON}
                        >
                            <Icon name='edit' className='text-body-md' />
                        </button>
                        <button
                            type='button'
                            onClick={onDelete}
                            disabled={model.deleting}
                            aria-label={t('delete_task_aria', { sequence: task.sequence })}
                            title={t('delete_task_aria', { sequence: task.sequence })}
                            className={cn(ICON_BUTTON, 'hover:text-light-error dark:hover:text-dark-error')}
                        >
                            <Icon name='delete' className='text-body-md' />
                        </button>
                    </div>
                )}
            </article>
        </li>
    );
}

/**
 * `server.schedule.tasks`: the tasks of a schedule in run order. The model's `ScheduleTaskForm`
 * powers the add/edit dialog (action, time offset, payload, continue on failure); deleting a task
 * asks first. `server.schedule` renders above this block in the detail page.
 */
export default function ScheduleTasks({ model, className }: ViewProps<'server.schedule.tasks'>) {
    const { t } = useT('schedules');
    const headingId = useId();
    const [dialog, setDialog] = useState<{ readonly task: ScheduleTask | null } | null>(null);
    const [deleting, setDeleting] = useState<ScheduleTask | null>(null);
    const [deletePending, setDeletePending] = useState(false);

    const confirmDelete = async () => {
        if (deleting === null || deletePending) return;

        setDeletePending(true);
        try {
            const removed = await model.actions.remove(deleting.id);
            if (removed) setDeleting(null);
        } catch {
            // The model has already reported the rejection with a toast.
        } finally {
            setDeletePending(false);
        }
    };

    const submitTask = async (values: ScheduleTaskValues): Promise<boolean> => {
        if (dialog === null) return false;

        return dialog.task === null ? model.actions.create(values) : model.actions.update(dialog.task.id, values);
    };

    return (
        <section aria-labelledby={headingId} className={cn('flex flex-col gap-md', className)}>
            <div className='flex flex-wrap items-center justify-between gap-md'>
                <div className='flex flex-col gap-xs'>
                    <h2
                        id={headingId}
                        className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
                    >
                        {t('tasks_title')}
                    </h2>
                    <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('tasks_description')}
                    </p>
                </div>
                {model.canUpdate && (
                    <button type='button' onClick={() => setDialog({ task: null })} className={QUIET_BUTTON}>
                        <Icon name='add' className='text-title-md' />
                        {t('add_task')}
                    </button>
                )}
            </div>

            {model.tasks.length === 0 ? (
                <div className='flex flex-col items-center justify-center gap-sm rounded-lg border border-dashed border-light-outline bg-light-surface-container/40 px-xl py-2xl text-center dark:border-dark-outline dark:bg-dark-surface-container/40'>
                    <Icon
                        name='event_repeat'
                        className='text-headline-lg text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    />
                    <p className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t('no_tasks_title')}
                    </p>
                    <p className='max-w-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('no_tasks_description')}
                    </p>
                    {model.canUpdate && (
                        <button
                            type='button'
                            onClick={() => setDialog({ task: null })}
                            className={cn(PRIMARY_BUTTON, 'mt-sm')}
                        >
                            <Icon name='add' className='text-title-md' />
                            {t('add_task')}
                        </button>
                    )}
                </div>
            ) : (
                <ol aria-label={t('tasks_label')} className='flex flex-col gap-sm'>
                    {model.tasks.map((task) => (
                        <TaskCard
                            key={task.id}
                            model={model}
                            task={task}
                            onEdit={() => setDialog({ task })}
                            onDelete={() => setDeleting(task)}
                        />
                    ))}
                </ol>
            )}

            {dialog !== null && (
                <TaskDialog
                    form={model.form}
                    task={dialog.task}
                    onClose={() => setDialog(null)}
                    onSubmit={submitTask}
                />
            )}

            {deleting !== null && (
                <ConfirmDialog
                    open
                    onClose={() => {
                        if (!deletePending) setDeleting(null);
                    }}
                    title={t('delete_task_title', { sequence: deleting.sequence })}
                    description={t('delete_task_description')}
                    confirmLabel={deletePending ? t('deleting') : t('delete_task_confirm')}
                    cancelLabel={t('task_cancel')}
                    tone='danger'
                    pending={deletePending || model.deleting}
                    onConfirm={() => void confirmDelete()}
                />
            )}
        </section>
    );
}
