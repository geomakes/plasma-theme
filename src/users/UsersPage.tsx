import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { ServerPageError, ServerPageFooter, useServerPageTitle } from '../databases/pageChrome';
import { SubusersLoading } from './SubuserList';
import { cn } from '../ui/cn';

/**
 * `page.server.users`: the page status of the subusers screen. The block owns the Stitch header
 * because its model carries the create/update/delete permissions.
 */
export default function UsersPage({ model, className }: ViewProps<'page.server.users'>) {
    const { t } = useT('users');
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
                <SubusersLoading />
            ) : (
                <View name='server.subusers' />
            )}
            <ServerPageFooter />
        </div>
    );
}
