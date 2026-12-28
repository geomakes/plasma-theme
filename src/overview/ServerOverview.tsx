import { useId, type ReactNode } from 'react';
import { ip } from '@pterodactyl/sdk';
import { useCopyrightText } from '../core/configStore';
import { useT } from '../i18n';
import { usePlasmaSettings } from '../core/themeSettings';
import { applySftpHostOverride } from '../core/sftpHosts';
import { Icon, type SymbolName } from '../icons';
import { PlayerCount, usePlayerCountVisible } from '../console/PlayerCount';
import { CopyValueButton } from './CopyValueButton';
import { ServerNotices } from './ServerNotices';
import { ServerPageHeader } from './ServerPageHeader';
import { primaryAddressOf } from './serverState';
import { ServerPresentationProvider } from './serverPresentation';
import { useDocumentTitle } from './useDocumentTitle';
import { useServerLiveStatus } from './useServerLiveStatus';
import { cn } from '../ui/cn';
import { PanelLink, View, useCurrentServerRequired, useServerPermission } from '../core/panelHost';

function InfoTile({
    label,
    children,
    className,
}: {
    readonly label: string;
    readonly children: ReactNode;
    readonly className?: string | undefined;
}) {
    return (
        <div
            className={cn(
                'flex min-w-0 flex-col gap-xs rounded border border-light-outline bg-light-surface-container-high/50 p-md dark:border-dark-outline dark:bg-dark-surface-container-high/50',
                className
            )}
        >
            <span className='font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {label}
            </span>
            {children}
        </div>
    );
}

function InfoValue({ value }: { readonly value: string }) {
    return (
        <span className='truncate font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface' title={value}>
            {value}
        </span>
    );
}

/**
 * Extension screen `dashboard`: the Stitch server dashboard. The header and the four stat cards,
 * three chart cards and quick actions read the real server, its live resources and permissions;
 * ServerStats publishes the memory reading the RAM alert uses, and only permitted quick actions
 * are rendered. The page keeps the existing `areaViews`/screen registrations untouched.
 */
export default function ServerOverview() {
    const server = useCurrentServerRequired();
    const { t } = useT('server_dashboard');
    const infoId = useId();
    const actionsId = useId();
    const live = useServerLiveStatus(server);
    const copyright = useCopyrightText();
    const canFiles = useServerPermission('file.*');
    const canBackups = useServerPermission('backup.*');
    const canSettings = useServerPermission(['settings.*', 'file.sftp'], true);

    const { identifier, node, uuid, sftp_details: sftp, egg_tags: tags } = server.attributes;
    const address = primaryAddressOf(server);
    const settings = usePlasmaSettings();
    const sftpUrl = `sftp://${applySftpHostOverride(ip(sftp.ip), settings.sftp_host_overrides)}:${sftp.port}`;
    const playersVisible = usePlayerCountVisible(address ?? '', tags, 'info');
    const params = { id: identifier };
    useDocumentTitle(`${server.attributes.name} | ${t('title')}`);

    const actions = [
        {
            key: 'console',
            label: t('action_console'),
            description: t('action_console_desc'),
            icon: 'terminal' as const,
            iconClass: 'bg-light-primary/15 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary-text',
            destination: { to: '/server/$id', params } as const,
        },
        ...(canFiles
            ? [
                  {
                      key: 'files',
                      label: t('action_files'),
                      description: t('action_files_desc'),
                      icon: 'folder' as const,
                      iconClass:
                          'bg-light-secondary/15 text-light-secondary dark:bg-dark-secondary/15 dark:text-dark-secondary',
                      destination: { to: '/server/$id/files', params } as const,
                  },
              ]
            : []),
        ...(canBackups
            ? [
                  {
                      key: 'backups',
                      label: t('action_backups'),
                      description: t('action_backups_desc'),
                      icon: 'cloud_upload' as const,
                      iconClass:
                          'bg-light-success/15 text-light-success dark:bg-dark-success/15 dark:text-dark-success',
                      destination: { to: '/server/$id/backups', params } as const,
                  },
              ]
            : []),
        ...(canSettings
            ? [
                  {
                      key: 'settings',
                      label: t('action_settings'),
                      description: t('action_settings_desc'),
                      icon: 'tune' as const,
                      iconClass:
                          'bg-light-warning/15 text-light-warning dark:bg-dark-warning/15 dark:text-dark-warning',
                      destination: { to: '/server/$id/settings', params } as const,
                  },
              ]
            : []),
    ];

    return (
        <ServerPresentationProvider value='dashboard'>
            <div className='flex min-h-0 flex-1 flex-col justify-between gap-lg' data-plasma-dashboard=''>
                <div className='flex flex-col gap-lg'>
                    <ServerPageHeader
                        server={server}
                        live={live}
                        description={server.attributes.description}
                        presentation='dashboard'
                    />

                    <View name='server.stats' />
                    <ServerNotices server={{ uuid: server.attributes.uuid, server }} />
                    <View name='server.graphs' />

                    <section className='grid grid-cols-1 gap-md lg:grid-cols-2'>
                        <article
                            className='flex flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'
                            aria-labelledby={infoId}
                        >
                            <h2
                                id={infoId}
                                className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
                            >
                                {t('server_information')}
                            </h2>
                            <div className='grid grid-cols-1 gap-md sm:grid-cols-2'>
                                <InfoTile label={t('node')}>
                                    <InfoValue value={node} />
                                </InfoTile>
                                <InfoTile label={t('server_id')}>
                                    <div className='flex min-w-0 items-center justify-between gap-sm'>
                                        <InfoValue value={uuid} />
                                        <CopyValueButton
                                            value={uuid}
                                            label={t('copy_uuid_label')}
                                            copiedMessage={t('copy_success')}
                                            failedMessage={t('copy_failed')}
                                        />
                                    </div>
                                </InfoTile>
                                <InfoTile
                                    label={t('sftp_connection')}
                                    className={playersVisible ? undefined : 'sm:col-span-2'}
                                >
                                    <InfoValue value={sftpUrl} />
                                </InfoTile>
                                {playersVisible && (
                                    <InfoTile label={t('active_players')}>
                                        <PlayerCount address={address ?? ''} tags={tags} variant='info' />
                                    </InfoTile>
                                )}
                            </div>
                        </article>

                        <article
                            className='flex flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'
                            aria-labelledby={actionsId}
                        >
                            <h2
                                id={actionsId}
                                className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'
                            >
                                {t('quick_actions')}
                            </h2>
                            <div className='grid grid-cols-1 gap-md sm:grid-cols-2'>
                                {actions.map((action) => (
                                    <QuickActionLink
                                        key={action.key}
                                        label={action.label}
                                        description={action.description}
                                        icon={action.icon}
                                        iconClass={action.iconClass}
                                        destination={action.destination}
                                    />
                                ))}
                            </div>
                        </article>
                    </section>
                </div>

                {copyright !== null && (
                    <footer className='flex items-center justify-center border-t border-light-outline/60 pt-md dark:border-dark-outline/60'>
                        <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {copyright}
                        </span>
                    </footer>
                )}
            </div>
        </ServerPresentationProvider>
    );
}

function QuickActionLink({
    label,
    description,
    icon,
    iconClass,
    destination,
}: {
    readonly label: string;
    readonly description: string;
    readonly icon: SymbolName;
    readonly iconClass: string;
    readonly destination:
        | { readonly to: '/server/$id'; readonly params: { readonly id: string } }
        | { readonly to: '/server/$id/files'; readonly params: { readonly id: string } }
        | { readonly to: '/server/$id/backups'; readonly params: { readonly id: string } }
        | { readonly to: '/server/$id/settings'; readonly params: { readonly id: string } };
}) {
    return (
        <PanelLink
            destination={destination}
            className='flex items-center gap-md rounded-sm border border-light-outline bg-light-surface-container-high/60 p-md transition-colors hover:border-light-primary/50 dark:border-dark-outline dark:bg-dark-surface-container-high/60 dark:hover:border-dark-primary/50'
        >
            <span
                className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded', iconClass)}
                aria-hidden='true'
            >
                <Icon name={icon} className='text-title-md' />
            </span>
            <span className='min-w-0'>
                <span className='block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface'>
                    {label}
                </span>
                <span className='block truncate font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {description}
                </span>
            </span>
        </PanelLink>
    );
}
