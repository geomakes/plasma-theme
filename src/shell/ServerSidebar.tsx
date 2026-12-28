import type { ReactNode } from 'react';
import type { AppLayoutModel, ServerArea } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { useServerAreaNavigation } from './areaNavigation';
import { SchemeToggle } from './SchemeToggle';
import { EverywhereLinks, NavSectionBlock, PanelNavItems, SidebarHeader } from './SidebarNav';
import { navGroupLabelClass, navListClass, navSlotsClass, serverSidebarFooterClass } from './styles';
import { CopyableAddress, ServerBackLink, ServerPowerMounts, ServerStatusBadge } from './serverChrome';
import type { ShellMountRefs } from './shellMounts';
import { UserMenu } from './UserMenu';
import { Slot } from '../core/panelHost';

export interface ServerSidebarProps {
    readonly model: AppLayoutModel;
    readonly area: ServerArea;
    readonly brand: ReactNode;
    readonly search: ReactNode;
    readonly onCloseDrawer: () => void;
    /** The shell mount points the power controls portal into (sidebar mode and top-bar mode). */
    readonly powerMountRefs: ShellMountRefs;
}

/**
 * The Stitch server sidebar: the wordmark and back link, the compact status card (power controls
 * through the shell mounts, state, name and copyable address), the grouped server navigation and
 * the user footer. The side console and billing footer land in the `server.navigation.*` slots.
 */
export function ServerSidebar({ model, area, brand, search, onCloseDrawer, powerMountRefs }: ServerSidebarProps) {
    const { t } = useT('shell');
    const { sections, badges, everywhere, adminLink, status, address } = useServerAreaNavigation(area);

    return (
        <>
            <div className='flex min-h-0 flex-1 flex-col gap-md'>
                <SidebarHeader brand={brand} search={search} onCloseDrawer={onCloseDrawer}>
                    <ServerBackLink />
                </SidebarHeader>

                <section
                    aria-label={t('server_card', { name: area.name })}
                    className='flex shrink-0 flex-col gap-sm rounded border border-light-outline bg-light-surface-container-high/60 p-sm dark:border-dark-outline dark:bg-dark-surface-container-high/60'
                >
                    <div className='flex flex-wrap items-center gap-xs'>
                        <ServerPowerMounts refs={powerMountRefs} />
                        <ServerStatusBadge status={status} className='ml-auto' />
                    </div>
                    <div className='min-w-0'>
                        <p className='truncate font-label text-label-lg text-light-on-surface dark:text-dark-on-surface'>
                            {area.name}
                        </p>
                        <CopyableAddress address={address} />
                    </div>
                </section>

                <nav
                    aria-label={t('nav_server')}
                    className='plasma-no-scrollbar flex min-h-0 flex-col gap-md overflow-y-auto pr-xs'
                >
                    <div className={navSlotsClass}>
                        <Slot name='nav.items.before' />
                    </div>
                    <div className={navSlotsClass}>
                        <Slot name='server.navigation.before' data={area.server} />
                    </div>
                    {sections.map((section) => (
                        <NavSectionBlock key={section.id} section={section} badges={badges} />
                    ))}
                    <EverywhereLinks categories={everywhere} variant='server' />
                    {adminLink !== null && (
                        <div className='flex flex-col gap-xs'>
                            <p className={navGroupLabelClass}>{t('server_groups_administration')}</p>
                            <ul role='list' className={navListClass}>
                                <PanelNavItems items={[adminLink]} badges={badges} variant='server' />
                            </ul>
                        </div>
                    )}
                    <div className={navSlotsClass}>
                        <Slot name='server.navigation.after' data={area.server} />
                    </div>
                    <div className={navSlotsClass}>
                        <Slot name='nav.items.after' />
                    </div>
                </nav>
            </div>
            <div className={serverSidebarFooterClass}>
                <UserMenu model={model} variant='full' />
                <SchemeToggle model={model} />
            </div>
        </>
    );
}
