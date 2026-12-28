import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ServerPageFooter, useServerPageTitle } from '../databases/pageChrome';
import { cn } from '../ui/cn';
import { Slot, View } from '../core/panelHost';

const CARD =
    'rounded-lg border border-light-outline bg-light-surface-container dark:border-dark-outline dark:bg-dark-surface-container';

function StartupHeader() {
    const { t } = useT('startup');

    return (
        <header className='flex flex-wrap items-center justify-between gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
            <div className='flex flex-col gap-xs'>
                <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                    {t('title')}
                </h1>
                <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('subtitle')}
                </p>
            </div>
        </header>
    );
}

function StartupSkeleton() {
    const { t } = useT('startup');

    return (
        <div role='status' aria-busy='true' aria-label={t('loading')} className='flex flex-col gap-lg'>
            <div className='grid grid-cols-1 gap-lg xl:grid-cols-3'>
                <div className={`${CARD} flex flex-col gap-md p-lg xl:col-span-2`}>
                    <span className='plasma-skeleton h-5 w-44 rounded-sm' />
                    <span className='plasma-skeleton h-20 w-full rounded-sm' />
                    <span className='plasma-skeleton h-4 w-3/4 rounded-sm' />
                </div>
                <div className={`${CARD} flex flex-col gap-md p-lg`}>
                    <span className='plasma-skeleton h-5 w-32 rounded-sm' />
                    <span className='plasma-skeleton h-10 w-full rounded-sm' />
                    <span className='plasma-skeleton h-16 w-full rounded-sm' />
                </div>
            </div>
            <div className={`${CARD} flex flex-col gap-md p-lg`}>
                <span className='plasma-skeleton h-5 w-48 rounded-sm' />
                <div className='grid grid-cols-1 gap-md md:grid-cols-2'>
                    <span className='plasma-skeleton h-24 w-full rounded-sm' />
                    <span className='plasma-skeleton h-24 w-full rounded-sm' />
                </div>
            </div>
        </div>
    );
}

/**
 * `page.server.startup`: the Stitch startup screen — the page header, the egg's `server.startup.form`
 * slot when it has one, the startup command beside the Docker image, and the environment variables.
 * Loading shows skeletons and a failed load shows the error with a retry.
 */
export default function StartupPage({ model, className }: ViewProps<'page.server.startup'>) {
    const { t } = useT('startup');
    useServerPageTitle(t('title'));

    return (
        <div className={cn('flex min-w-0 flex-1 flex-col gap-lg', className)} data-plasma-startup=''>
            <StartupHeader />

            {model.error !== null ? (
                <div
                    role='alert'
                    className={cn(
                        CARD,
                        'flex flex-col items-start gap-md border-light-error/40 p-lg dark:border-dark-error/40'
                    )}
                >
                    <div className='flex items-center gap-sm text-light-error dark:text-dark-primary-text'>
                        <Icon name='warning' className='text-title-md' />
                        <h2 className='font-headline text-title-md'>{t('error_title')}</h2>
                    </div>
                    <p className='font-body text-body-sm text-light-error dark:text-dark-primary-text'>{model.error}</p>
                    <button
                        type='button'
                        onClick={model.retry}
                        className='inline-flex h-9 items-center justify-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 dark:bg-dark-primary dark:text-dark-on-primary'
                    >
                        <Icon name='refresh' className='text-title-md' />
                        <span>{t('retry')}</span>
                    </button>
                </div>
            ) : model.loading ? (
                <StartupSkeleton />
            ) : (
                <>
                    {model.slot !== null && <Slot name='server.startup.form' data={model.slot} />}
                    <div className='grid grid-cols-1 gap-lg xl:grid-cols-3'>
                        <div className='min-w-0 xl:col-span-2'>
                            <View name='server.startup.command' />
                        </div>
                        <div className='min-w-0'>
                            <View name='server.startup.image' />
                        </div>
                    </div>
                    <View name='server.startup.variables' />
                </>
            )}
            <ServerPageFooter />
        </div>
    );
}
