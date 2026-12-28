import { useId } from 'react';
import { ip } from '@pterodactyl/sdk';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { usePlasmaSettings } from '../core/themeSettings';
import { applySftpHostOverride } from '../core/sftpHosts';
import { Icon } from '../icons';
import { CopyButton } from '../ui/CopyButton';
import { cn } from '../ui/cn';

const CARD =
    'flex max-w-3xl flex-col gap-lg rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container';
const TILE =
    'flex items-center justify-between gap-sm rounded-sm border border-light-outline bg-light-surface p-md dark:border-dark-outline dark:bg-dark-surface';
const TILE_LABEL =
    'font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant';
const TILE_VALUE = 'truncate font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface';
const PRIMARY =
    'inline-flex h-9 shrink-0 items-center justify-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 dark:bg-dark-primary dark:text-dark-on-primary';

/**
 * `server.sftp`: the Stitch SFTP access panel. The address (`sftp://host:port`, IPv6 bracketed)
 * and username are copyable, the password note is explained, and "Connect" opens the user's SFTP
 * client with `sftp://username@host:port`. Renders nothing without the `file.sftp` permission.
 */
export default function ServerSftp({ model, className }: ViewProps<'server.sftp'>) {
    const { t } = useT('settings');
    const headingId = useId();

    if (!model.allowed) return null;

    const settings = usePlasmaSettings();
    const host = `${applySftpHostOverride(ip(model.ip), settings.sftp_host_overrides)}:${model.port}`;
    const address = `sftp://${host}`;
    const launch = `sftp://${model.username}@${host}`;

    return (
        <section aria-labelledby={headingId} className={cn(CARD, className)}>
            <div>
                <h2
                    id={headingId}
                    className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
                >
                    {t('sftp_title')}
                </h2>
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('sftp_description')}
                </p>
            </div>

            <div className='grid grid-cols-1 gap-md md:grid-cols-2'>
                <div className={TILE}>
                    <div className='min-w-0'>
                        <div className={TILE_LABEL}>{t('sftp_address')}</div>
                        <div className={TILE_VALUE}>{address}</div>
                    </div>
                    <CopyButton
                        text={address}
                        label='SFTP address'
                        className='shrink-0'
                        ariaLabel={t('sftp_address_copy')}
                        copiedMessage={t('copied')}
                        failedMessage={t('copy_failed')}
                    />
                </div>
                <div className={TILE}>
                    <div className='min-w-0'>
                        <div className={TILE_LABEL}>{t('sftp_username')}</div>
                        <div className={TILE_VALUE}>{model.username}</div>
                    </div>
                    <CopyButton
                        text={model.username}
                        label='SFTP username'
                        className='shrink-0'
                        ariaLabel={t('sftp_username_copy')}
                        copiedMessage={t('copied')}
                        failedMessage={t('copy_failed')}
                    />
                </div>
            </div>

            <div className='rounded-sm border border-light-warning/30 bg-light-warning/10 p-md font-body text-body-sm text-light-on-surface dark:border-dark-warning/30 dark:bg-dark-warning/10 dark:text-dark-on-surface'>
                {t('sftp_password_note')}
            </div>

            <div className='flex flex-wrap items-center justify-between gap-md'>
                <span className='font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('sftp_open_client')}
                </span>
                <a
                    href={launch}
                    aria-label={t('sftp_connect_aria', { address: `${model.username}@${host}` })}
                    className={PRIMARY}
                >
                    <Icon name='open_in_new' className='text-body-md' />
                    <span>{t('sftp_connect')}</span>
                </a>
            </div>
        </section>
    );
}
