import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { AllocationsLoading } from './Allocations';
import { ServerPageError, ServerPageFooter, useServerPageTitle } from '../databases/pageChrome';
import { cn } from '../ui/cn';

/**
 * `page.server.network`: the page status of the network screen. The block owns the Stitch header
 * because its model carries the allocation quota and the create permission.
 */
export default function NetworkPage({ model, className }: ViewProps<'page.server.network'>) {
    const { t } = useT('network');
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
                <AllocationsLoading />
            ) : (
                <View name='server.allocations' />
            )}
            <ServerPageFooter />
        </div>
    );
}
