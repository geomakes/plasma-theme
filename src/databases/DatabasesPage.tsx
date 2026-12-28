import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { DatabasesLoading } from './Databases';
import { ServerPageError, ServerPageFooter, useServerPageTitle } from './pageChrome';
import { cn } from '../ui/cn';

/**
 * `page.server.databases`: the page status of the databases screen. While the page loads it shows
 * the real heading over skeleton cards; a failure replaces the block with the retryable error.
 * The block owns the Stitch header because its model carries the quota counts and create permission.
 */
export default function DatabasesPage({ model, className }: ViewProps<'page.server.databases'>) {
    const { t } = useT('databases');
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
                <DatabasesLoading />
            ) : (
                <View name='server.databases' />
            )}
            <ServerPageFooter />
        </div>
    );
}
