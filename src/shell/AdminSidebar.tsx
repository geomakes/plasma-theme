import type { ReactNode } from 'react';
import { Slot, type AdminArea, type AppLayoutModel } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { useAdminAreaNavigation } from './areaNavigation';
import { SchemeToggle } from './SchemeToggle';
import { EverywhereLinks, NavGroupBlock, SidebarHeader } from './SidebarNav';
import { navSlotsClass, sidebarFooterClass } from './styles';
import { UserMenu } from './UserMenu';

export interface AdminSidebarProps {
    readonly model: AppLayoutModel;
    readonly area: AdminArea;
    readonly brand: ReactNode;
    readonly search: ReactNode;
    readonly onCloseDrawer: () => void;
}

/**
 * The admin sidebar of the Stitch admin screens: Basic Administration, Management and Service
 * Management groups built from the admin area's own Panel items (the Plasma Theme Editor screen
 * is added if the Panel did not list it), the "Everywhere" links and the user footer. The
 * `panel.navigation.*` and `nav.items.*` slots render here.
 */
export function AdminSidebar({ model, area, brand, search, onCloseDrawer }: AdminSidebarProps) {
    const { t } = useT('shell');
    const { groups, badges, everywhere } = useAdminAreaNavigation(area);

    return (
        <>
            <div className='flex flex-col gap-xl'>
                <SidebarHeader brand={brand} search={search} onCloseDrawer={onCloseDrawer} />
                <nav aria-label={t('nav_admin')} className='flex flex-col gap-md'>
                    <div className={navSlotsClass}>
                        <Slot name='nav.items.before' />
                    </div>
                    <div className={navSlotsClass}>
                        <Slot name='panel.navigation.before' />
                    </div>
                    {groups.map((group) => (
                        <NavGroupBlock key={group.id} group={group} badges={badges} variant='admin' />
                    ))}
                    <EverywhereLinks categories={everywhere} variant='admin' />
                    <div className={navSlotsClass}>
                        <Slot name='panel.navigation.after' />
                    </div>
                    <div className={navSlotsClass}>
                        <Slot name='nav.items.after' />
                    </div>
                </nav>
            </div>
            <div className={sidebarFooterClass}>
                <UserMenu model={model} variant='full' />
                <SchemeToggle model={model} />
            </div>
        </>
    );
}
