import type { ReactNode } from 'react';
import type { AppArea, AppLayoutModel, ServerArea } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { primaryAddressOf } from '../overview/serverState';
import { SchemeToggle } from './SchemeToggle';
import { CopyableAddress, ServerBackLink, ServerPowerMounts, ServerStatusBadge } from './serverChrome';
import { ShellDivider, ShellNav } from './shellNav';
import type { ShellMountRefs } from './shellMounts';
import { serverSidebarStatus } from './serverStatus';
import {
    dockClass,
    dockContainerClass,
    iconButtonClass,
    railShellClass,
    serverHeaderClass,
    serverTopbarClass,
} from './styles';
import { UserMenu } from './UserMenu';
import { PanelLink } from '../core/panelHost';

/*
 * Desktop chrome for the `rail`, `dock` and server `topbar` shell styles. They reuse the sidebar
 * building blocks (`ShellNav`, the server status pieces, the user menu and scheme toggle), so
 * every shell keeps the same navigation, slots, account controls and server power mounts.
 */

/** The admin's "Exit to client area" link, shown where the classic top bar is absent. */
function ExitAdminLink({ model }: { readonly model: AppLayoutModel }) {
    const { t } = useT('shell');
    const dashboard = model.links.find((link) => link.id === 'dashboard');

    if (dashboard === undefined) return null;

    return (
        <PanelLink
            destination={dashboard.destination}
            aria-label={t('topbar_exit_admin')}
            title={t('topbar_exit_admin')}
            className={iconButtonClass}
        >
            <Icon name='logout' className='text-title-md' />
        </PanelLink>
    );
}

export interface RailShellProps {
    readonly model: AppLayoutModel;
    readonly area: AppArea;
    /** The compact brand mark. */
    readonly brand: ReactNode;
    /** The `app.search` trigger when the rail owns it (server area, or a hidden top bar). */
    readonly search: ReactNode;
    /** Admin only: the exit link when the top bar (which normally carries it) is hidden. */
    readonly showExitAdmin: boolean;
}

/**
 * A narrow floating icon-only rail at the left of the shell (`rail` shell style, desktop). It holds
 * the brand mark, the search trigger when no top bar is drawn, the whole area navigation as icon
 * buttons (`title` + `aria-label` + visually hidden labels) and the compact account controls.
 */
export function RailShell({ model, area, brand, search, showExitAdmin }: RailShellProps) {
    const { t } = useT('shell');

    return (
        <aside id='plasma-sidebar' aria-label={t('nav_menu')} data-plasma-rail='' className={railShellClass}>
            <div className='flex w-full flex-col items-center gap-sm'>
                {brand}
                {search}
            </div>
            <ShellNav model={model} area={area} appearance='rail' />
            <div className='flex w-full flex-col items-center gap-xs border-t border-light-outline pt-sm dark:border-dark-outline'>
                <UserMenu model={model} variant='compact' />
                <SchemeToggle model={model} />
                {showExitAdmin ? <ExitAdminLink model={model} /> : null}
            </div>
        </aside>
    );
}

export interface DockShellProps {
    readonly model: AppLayoutModel;
    readonly area: AppArea;
    /** The compact brand mark at the start of the dock. */
    readonly brand: ReactNode;
    /** The `app.search` trigger when the dock owns it (no top bar, non-server). */
    readonly search: ReactNode;
    /** The scheme toggle and account menu when the dock owns them (no top bar). */
    readonly showAccount: boolean;
    /** Admin only: the exit link when the top bar (which normally carries it) is hidden. */
    readonly showExitAdmin: boolean;
}

/**
 * A horizontal floating dock pinned at the bottom of the viewport (`dock` shell style, desktop):
 * brand mark, the area navigation as icons with short labels, then the search trigger and account
 * controls when the top bar is hidden (or, on servers, the account controls live in the header).
 */
export function DockShell({ model, area, brand, search, showAccount, showExitAdmin }: DockShellProps) {
    const hasExtras = (search !== null && search !== undefined) || showAccount || showExitAdmin;

    return (
        <div className={dockContainerClass} data-plasma-dock-wrap=''>
            <div className={dockClass} data-plasma-dock=''>
                {brand}
                <ShellDivider className='mx-xs h-7 w-px' />
                <ShellNav model={model} area={area} appearance='dock' />
                {hasExtras ? (
                    <>
                        <ShellDivider className='mx-xs h-7 w-px' />
                        {search}
                        {showExitAdmin ? <ExitAdminLink model={model} /> : null}
                        {showAccount ? (
                            <>
                                <SchemeToggle model={model} />
                                <UserMenu model={model} variant='compact' />
                            </>
                        ) : null}
                    </>
                ) : null}
            </div>
        </div>
    );
}

export interface ServerHeaderProps {
    readonly model: AppLayoutModel;
    readonly area: ServerArea;
    readonly powerMountRefs: ShellMountRefs;
    /** The `app.search` trigger when the header owns it (the `dock` shell style). */
    readonly search?: ReactNode;
    /** The scheme toggle and account menu when the header owns them (the `dock` shell style). */
    readonly accountControls?: boolean;
}

/**
 * The server's sticky header for the `rail` and `dock` shell styles: back link, state, name,
 * copyable address and both power mounts (the `server.power` portals). In `dock` it also carries
 * the search trigger and the compact account controls, which the rail keeps in its own footer.
 */
export function ServerHeader({ model, area, powerMountRefs, search, accountControls = false }: ServerHeaderProps) {
    const { t } = useT('shell');
    const status = serverSidebarStatus(area, t);
    const address = primaryAddressOf(area.server);
    const hasRight = (search !== null && search !== undefined) || accountControls;

    return (
        <header className={serverHeaderClass} data-plasma-server-header=''>
            <div className='flex min-w-0 flex-1 flex-wrap items-center gap-md'>
                <ServerBackLink />
                <section
                    aria-label={t('server_card', { name: area.name })}
                    className='flex min-w-0 flex-wrap items-center gap-md'
                >
                    <ServerPowerMounts refs={powerMountRefs} />
                    <ServerStatusBadge status={status} />
                    <p className='min-w-0 max-w-[16rem] truncate font-label text-label-lg text-light-on-surface dark:text-dark-on-surface'>
                        {area.name}
                    </p>
                    <CopyableAddress address={address} />
                </section>
            </div>
            {hasRight ? (
                <div className='flex shrink-0 items-center gap-sm'>
                    {search}
                    {accountControls ? (
                        <>
                            <SchemeToggle model={model} />
                            <UserMenu model={model} variant='compact' />
                        </>
                    ) : null}
                </div>
            ) : null}
        </header>
    );
}

export interface ServerTopbarProps {
    readonly model: AppLayoutModel;
    readonly area: ServerArea;
    readonly brand: ReactNode;
    readonly search: ReactNode;
    readonly powerMountRefs: ShellMountRefs;
}

/**
 * The server's sticky top navigation bar (`topbar` shell style): a first row with the brand, back
 * link, state, name, address, power mounts and the account controls, and a second row with the
 * full server navigation as a horizontal strip.
 */
export function ServerTopbar({ model, area, brand, search, powerMountRefs }: ServerTopbarProps) {
    const { t } = useT('shell');
    const status = serverSidebarStatus(area, t);
    const address = primaryAddressOf(area.server);

    return (
        <header className={serverTopbarClass} data-plasma-topbar='' data-plasma-server-header=''>
            <div className='flex min-w-0 flex-wrap items-center justify-between gap-md'>
                <div className='flex min-w-0 flex-1 flex-wrap items-center gap-md'>
                    {brand}
                    <ShellDivider className='h-6 w-px' />
                    <ServerBackLink />
                    <section
                        aria-label={t('server_card', { name: area.name })}
                        className='flex min-w-0 flex-wrap items-center gap-md'
                    >
                        <ServerPowerMounts refs={powerMountRefs} />
                        <ServerStatusBadge status={status} />
                        <p className='min-w-0 max-w-[14rem] truncate font-label text-label-lg text-light-on-surface dark:text-dark-on-surface'>
                            {area.name}
                        </p>
                        <CopyableAddress address={address} />
                    </section>
                </div>
                <div className='flex shrink-0 items-center gap-sm'>
                    {search}
                    <SchemeToggle model={model} />
                    <UserMenu model={model} variant='compact' />
                </div>
            </div>
            <div className='flex w-full min-w-0 items-center'>
                <ShellNav model={model} area={area} appearance='bar' />
            </div>
        </header>
    );
}
