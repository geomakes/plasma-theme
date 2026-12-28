import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { ServerPageFooter, useServerPageTitle } from '../databases/pageChrome';
import { cn } from '../ui/cn';

/**
 * `page.server.activity`: the Stitch server activity page. Its heading and subtitle are static;
 * the shared `activity.log` block below owns the filters, the date-grouped timeline, its loading
 * and error states and the page controls (`page.server.activity`'s model is only a composition
 * marker, not a page status).
 */
export default function ServerActivityPage({ className }: ViewProps<'page.server.activity'>) {
    const { t } = useT('activity');
    useServerPageTitle(t('title'));

    return (
        <div className={cn('flex flex-1 flex-col gap-lg', className)}>
            <header className='flex flex-col gap-xs border-b border-light-outline pb-md dark:border-dark-outline'>
                <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                    {t('title')}
                </h1>
                <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('subtitle')}
                </p>
            </header>

            <View name='activity.log' scope='server' />
            <ServerPageFooter />
        </div>
    );
}
