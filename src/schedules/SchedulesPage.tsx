import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { ServerPageError, ServerPageFooter, useServerPageTitle } from '../databases/pageChrome';
import { SchedulesLoading } from './ScheduleList';
import { cn } from '../ui/cn';

/**
 * `page.server.schedules`: the page status of the schedules screen. The block owns the Stitch
 * header because its model carries the create/update permissions and the list itself.
 */
export default function SchedulesPage({ model, className }: ViewProps<'page.server.schedules'>) {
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
                <SchedulesLoading />
            ) : (
                <View name='server.schedules' />
            )}
            <ServerPageFooter />
        </div>
    );
}
