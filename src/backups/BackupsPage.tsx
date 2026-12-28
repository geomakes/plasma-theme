import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { BackupsLoading } from './Backups';
import { ServerPageError, ServerPageFooter, useServerPageTitle } from '../databases/pageChrome';
import { cn } from '../ui/cn';

/**
 * `page.server.backups`: the page status of the backups screen. The block owns the Stitch header
 * because its model carries the backup count, the limit and the action permissions.
 */
export default function BackupsPage({ model, className }: ViewProps<'page.server.backups'>) {
    const { t } = useT('backups');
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
                <BackupsLoading />
            ) : (
                <View name='server.backups' />
            )}
            <ServerPageFooter />
        </div>
    );
}
