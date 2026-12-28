import type { SdkServer as Server } from '@pterodactyl/sdk';
import { uptimeToString } from '../console/format';
import { usePlasmaSettings } from '../core/themeSettings';
import { useServerEggArtwork } from '../dashboard/dashboardApi';
import { useT } from '../i18n';
import { PowerPresentationProvider, useHeaderPowerSlots } from '../power/powerPresentation';
import type { ServerLiveStatus } from './useServerLiveStatus';
import { cn } from '../ui/cn';
import { PanelLink, View } from '../core/panelHost';

export interface ServerPageHeaderProps {
    readonly server: Server;
    readonly live: ServerLiveStatus;
    /** The server description; omitted when empty. */
    readonly description: string | null;
    /** Which power presentation the header's power controls use. */
    readonly presentation: 'dashboard' | 'console';
}

/**
 * The shared server page header of the console and the server dashboard: breadcrumb
 * `Servers / <name>`, the uptime, the description line and the power controls. The server's state
 * is shown once, in the shell's status card.
 * Sticky and full-bleed inside the shell's main column, exactly like the Stitch console header —
 * both screens use the same component so they cannot drift apart.
 */
export function ServerPageHeader({ server, live, description, presentation }: ServerPageHeaderProps) {
    const { t } = useT('console');
    const settings = usePlasmaSettings();
    const powerSlots = useHeaderPowerSlots();
    const uptime = live.uptimeMs === null ? null : uptimeToString(live.uptimeMs);
    const text = description?.trim() ?? '';
    const eggArtwork = useServerEggArtwork(server.attributes.uuid, settings.server_page_background === 'egg');
    const hasArtwork = settings.server_page_background === 'egg' && eggArtwork !== null;

    return (
        <header
            className={cn(
                'sticky top-0 z-20 -mx-lg flex min-h-topbar shrink-0 flex-wrap items-center justify-between gap-md border-b border-light-outline bg-light-surface-container/75 px-lg py-sm backdrop-blur-md dark:border-dark-outline dark:bg-dark-surface-container/75 sm:-mx-xl sm:flex-nowrap sm:px-xl',
                hasArtwork && 'bg-cover bg-center'
            )}
            data-plasma-server-bg={settings.server_page_background === 'egg' ? 'egg' : 'solid'}
            style={
                hasArtwork
                    ? {
                          backgroundImage: `linear-gradient(rgba(0,0,0,0.55),rgba(0,0,0,0.55)), url("${eggArtwork}")`,
                      }
                    : undefined
            }
        >
            <div className='flex min-w-0 flex-1 flex-col gap-xs'>
                <div className='flex min-w-0 flex-wrap items-center gap-md'>
                    <nav aria-label={t('breadcrumb')} className='flex min-w-0 items-center gap-sm'>
                        <PanelLink
                            destination={{ to: '/' }}
                            className='shrink-0 font-body text-body-md text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                        >
                            {t('servers')}
                        </PanelLink>
                        <span
                            className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            aria-hidden='true'
                        >
                            /
                        </span>
                        <h1 className='truncate font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface'>
                            {server.attributes.name}
                        </h1>
                    </nav>
                    <span className='hidden whitespace-nowrap font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant sm:inline'>
                        {uptime === null ? '—' : t('uptime_up', { duration: uptime })}
                    </span>
                </div>
                {text !== '' && (
                    <p className='line-clamp-2 break-words font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {text}
                    </p>
                )}
            </div>
            <div className='flex shrink-0 items-center gap-sm'>
                <PowerPresentationProvider value={presentation} slots={powerSlots}>
                    <View name='server.power' />
                </PowerPresentationProvider>
            </div>
        </header>
    );
}
