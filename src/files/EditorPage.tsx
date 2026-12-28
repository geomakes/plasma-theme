import { Fragment } from 'react';
import { PanelLink } from '@pterodactyl/sdk';
import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { CARD, ERROR_TEXT, PRIMARY_BUTTON, QUIET_BUTTON } from './filesStyles';
import { cn } from '../ui/cn';

function BackButton({ onClick }: { readonly onClick: () => void }) {
    const { t } = useT('files');

    return (
        <button type='button' onClick={onClick} className={QUIET_BUTTON}>
            <Icon name='arrow_back' className='text-title-md' />
            <span>{t('back_to_files')}</span>
        </button>
    );
}

/**
 * `page.server.files.editor`: the Stitch IDE-styled editor page around `server.files.editor`.
 * The breadcrumb path leads back to each folder; a loading or failed document shows a skeleton or
 * an error block with the way back to the files list.
 */
export default function EditorPage({ model, className }: ViewProps<'page.server.files.editor'>) {
    const { t } = useT('files');
    return (
        <div className={cn('flex min-w-0 flex-col gap-lg', className)} data-plasma-editor-page=''>
            <header className='flex flex-wrap items-center justify-between gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
                <div className='flex flex-col gap-xs'>
                    <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                        {t('editor_title')}
                    </h1>
                    <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('editor_subtitle')}
                    </p>
                </div>
                <BackButton onClick={model.back} />
            </header>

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
                        <h2 className='font-headline text-title-md'>{t('editor_error_title')}</h2>
                    </div>
                    <p className={ERROR_TEXT}>{model.error}</p>
                    <button type='button' onClick={model.back} className={PRIMARY_BUTTON}>
                        <Icon name='arrow_back' className='text-title-md' />
                        <span>{t('back_to_files')}</span>
                    </button>
                </div>
            ) : model.loading ? (
                <div className={CARD} role='status' aria-busy='true' aria-label={t('editor_loading')}>
                    <div className='flex items-center gap-sm border-b border-light-outline px-md py-sm dark:border-dark-outline'>
                        <span className='plasma-skeleton h-5 w-40 rounded-sm' />
                        <span className='plasma-skeleton ml-auto h-8 w-24 rounded-sm' />
                    </div>
                    <div className='flex flex-col gap-sm p-lg'>
                        {[0, 1, 2, 3, 4, 5, 6, 7].map((line) => (
                            <span
                                key={line}
                                className='plasma-skeleton h-3.5 rounded-sm'
                                style={{ width: `${[62, 44, 80, 55, 70, 38, 76, 50][line] ?? 50}%` }}
                            />
                        ))}
                    </div>
                </div>
            ) : (
                <>
                    <nav
                        aria-label={t('path_label')}
                        className='inline-flex h-9 min-w-0 max-w-full items-center gap-sm overflow-hidden rounded-sm border border-light-outline bg-light-surface-container px-md font-mono text-mono-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface-variant'
                    >
                        <Icon
                            name='folder_open'
                            className='shrink-0 text-body-md text-light-primary dark:text-dark-primary'
                            aria-hidden
                        />
                        <span aria-hidden='true'>/</span>
                        {model.breadcrumbs.map((crumb) => (
                            <Fragment key={crumb.path}>
                                {crumb.destination !== null ? (
                                    <PanelLink
                                        destination={crumb.destination}
                                        className='shrink-0 transition-colors duration-state-change ease-state-change hover:text-light-on-surface dark:hover:text-dark-on-surface'
                                    >
                                        {crumb.name}
                                    </PanelLink>
                                ) : (
                                    <span className='shrink-0 text-light-on-surface dark:text-dark-on-surface'>
                                        {crumb.name}
                                    </span>
                                )}
                                <span aria-hidden='true'>/</span>
                            </Fragment>
                        ))}
                        <span className='truncate font-medium text-light-on-surface dark:text-dark-on-surface'>
                            {model.file ?? t('new_file_badge')}
                        </span>
                    </nav>
                    <View name='server.files.editor' />
                </>
            )}
        </div>
    );
}
