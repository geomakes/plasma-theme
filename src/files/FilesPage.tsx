import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ServerPageFooter, useServerPageTitle } from '../databases/pageChrome';
import { CARD, ERROR_TEXT, PRIMARY_BUTTON } from './filesStyles';
import { cn } from '../ui/cn';
import { Slot, View } from '../core/panelHost';

/**
 * `page.server.files`: the Stitch Files screen. The header, the `server.files.before/after` slots
 * and the file manager; the manager keeps its toolbar visible and shows its own loading state
 * while each directory lists, so only a failed listing replaces the page with the error block.
 */
export default function FilesPage({ model, className }: ViewProps<'page.server.files'>) {
    const { t } = useT('files');
    useServerPageTitle(t('title'));

    if (model.error !== null) {
        return (
            <div className={cn('flex min-w-0 flex-1 flex-col gap-lg', className)} data-plasma-files-page=''>
                <header className='flex flex-col gap-xs'>
                    <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                        {t('title')}
                    </h1>
                    <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('subtitle')}
                    </p>
                </header>
                <div
                    role='alert'
                    className={cn(
                        CARD,
                        'flex flex-col items-start gap-md border-light-error/40 p-lg dark:border-dark-error/40'
                    )}
                >
                    <div className='flex items-center gap-sm text-light-error dark:text-dark-primary-text'>
                        <Icon name='warning' className='text-title-md' />
                        <h2 className='font-headline text-title-md'>{t('page_error_title')}</h2>
                    </div>
                    <p className={ERROR_TEXT}>{model.error}</p>
                    <button type='button' onClick={model.retry} className={PRIMARY_BUTTON}>
                        <Icon name='refresh' className='text-title-md' />
                        <span>{t('retry')}</span>
                    </button>
                </div>
                <ServerPageFooter />
            </div>
        );
    }

    return (
        <div className={cn('flex min-w-0 flex-1 flex-col gap-lg', className)} data-plasma-files-page=''>
            <header className='flex flex-col gap-xs'>
                <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                    {t('title')}
                </h1>
                <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('subtitle')}
                </p>
            </header>
            <Slot name='server.files.before' />
            <View name='server.files.manager' />
            <Slot name='server.files.after' />
            <ServerPageFooter />
        </div>
    );
}
