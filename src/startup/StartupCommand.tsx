import { useId } from 'react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { CopyButton } from '../ui/CopyButton';
import { cn } from '../ui/cn';

const CARD =
    'flex h-full flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container';

/**
 * `server.startup.command`: the effective startup command (already resolved by the panel). The
 * command is defined by the egg, so the card shows it read-only with a copy action and explains
 * the dynamic variables the egg resolves on boot.
 */
export default function StartupCommand({ model, className }: ViewProps<'server.startup.command'>) {
    const { t } = useT('startup');
    const headingId = useId();

    return (
        <section aria-labelledby={headingId} className={cn(CARD, className)}>
            <div className='flex flex-wrap items-center justify-between gap-sm'>
                <div className='flex items-center gap-sm'>
                    <Icon name='terminal' className='text-title-md text-light-primary dark:text-dark-primary-text' />
                    <h2
                        id={headingId}
                        className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
                    >
                        {t('command_title')}
                    </h2>
                </div>
                {model.command !== null && (
                    <CopyButton
                        text={model.command}
                        label='startup command'
                        ariaLabel={t('command_copy')}
                        copiedMessage={t('copied')}
                        failedMessage={t('copy_failed')}
                    />
                )}
            </div>

            {model.command === null ? (
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('command_unavailable')}
                </p>
            ) : (
                <pre className='m-0 overflow-x-auto whitespace-pre-wrap break-all rounded-sm border border-light-outline bg-light-surface p-md font-mono text-mono-sm leading-6 text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface'>
                    <code>{model.command}</code>
                </pre>
            )}

            <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {t('command_help_prefix')}{' '}
                <code className='font-mono text-mono-sm text-light-primary dark:text-dark-primary-text'>
                    {'{{SERVER_MEMORY}}'}
                </code>{' '}
                {t('command_help_and')}{' '}
                <code className='font-mono text-mono-sm text-light-primary dark:text-dark-primary-text'>
                    {'{{SERVER_JARFILE}}'}
                </code>{' '}
                {t('command_help_suffix')}
            </p>
            <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant/80'>
                {t('command_readonly_note')}
            </p>
        </section>
    );
}
