import { PanelLink } from '@pterodactyl/sdk';
import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ServerPageFooter, useServerPageTitle } from '../databases/pageChrome';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { cn } from '../ui/cn';

function CreateSubuserLoading() {
    const { t } = useT('users');

    return (
        <SkeletonGroup label={t('form_loading')} className='flex flex-col gap-md'>
            <Skeleton className='h-10 w-full rounded-sm' />
            <Skeleton className='h-5 w-40' />
            {[0, 1, 2].map((index) => (
                <div
                    key={index}
                    className='flex flex-col gap-sm rounded-lg border border-light-outline p-md dark:border-dark-outline'
                >
                    <Skeleton className='h-5 w-28' />
                    <Skeleton className='h-4 w-64 max-w-full' />
                    <Skeleton className='h-8 w-full' />
                </div>
            ))}
        </SkeletonGroup>
    );
}

/**
 * `page.server.users.create`: the standalone invite page (the user route `/server/<id>/users/new`).
 * It frames the engine's `server.subuserForm` view with a back link and the Stitch heading; the
 * list page invites through the same form in a dialog.
 */
export default function CreateSubuserPage({ model, className }: ViewProps<'page.server.users.create'>) {
    const { t } = useT('users');
    useServerPageTitle(t('title'));

    return (
        <div className={cn('flex flex-1 flex-col gap-lg', className)}>
            <header className='flex flex-col gap-xs border-b border-light-outline pb-md dark:border-dark-outline'>
                <PanelLink
                    destination={{ to: '/server/$id/users', params: { id: model.serverId } }}
                    className='inline-flex w-fit items-center gap-xs font-label text-label-sm text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                >
                    <Icon name='arrow_back' className='text-body-md' />
                    {t('back_to_users')}
                </PanelLink>
                <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                    {t('create_page_title')}
                </h1>
                <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('create_page_description')}
                </p>
            </header>

            {model.loading ? <CreateSubuserLoading /> : <View name='server.subuserForm' />}
            <ServerPageFooter />
        </div>
    );
}
