import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { ServerPageError, ServerPageFooter, useServerPageTitle } from '../databases/pageChrome';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { ScheduleDetailsLoading } from './ScheduleDetails';
import { cn } from '../ui/cn';

function TasksLoading() {
    const { t } = useT('schedules');

    return (
        <SkeletonGroup label={t('loading')} className='flex flex-col gap-sm'>
            {[0, 1].map((index) => (
                <div
                    key={index}
                    className='flex items-center justify-between gap-md rounded-lg border border-light-outline bg-light-surface-container p-md dark:border-dark-outline dark:bg-dark-surface-container'
                >
                    <div className='flex items-center gap-md'>
                        <Skeleton className='h-7 w-7 rounded-sm' />
                        <Skeleton className='h-10 w-56' />
                    </div>
                    <Skeleton className='h-8 w-20 rounded-sm' />
                </div>
            ))}
        </SkeletonGroup>
    );
}

/**
 * `page.server.schedules.detail`: the page status of one schedule. Once loaded, `server.schedule`
 * draws the header, cron and actions while `server.schedule.tasks` lists and edits the tasks.
 */
export default function ScheduleDetailPage({ model, className }: ViewProps<'page.server.schedules.detail'>) {
    const { t } = useT('schedules');
    useServerPageTitle(t('title'));

    return (
        <div className={cn('flex flex-1 flex-col gap-lg', className)}>
            {model.error !== null ? (
                <ServerPageError
                    title={t('load_error')}
                    message={model.error}
                    retryLabel={t('retry')}
                    onRetry={model.retry}
                />
            ) : model.loading ? (
                <>
                    <ScheduleDetailsLoading />
                    <TasksLoading />
                </>
            ) : (
                <>
                    <View name='server.schedule' />
                    <View name='server.schedule.tasks' />
                </>
            )}
            <ServerPageFooter />
        </div>
    );
}
