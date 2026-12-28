import type { ReactNode } from 'react';
import type { AccountArea, AppLayoutModel, DashboardArea } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { useUserAreaNavigation } from './areaNavigation';
import { SchemeToggle } from './SchemeToggle';
import { UserMenu } from './UserMenu';
import { CustomCategoryBlock, EverywhereLinks, PrimaryNavList, SidebarHeader } from './SidebarNav';
import { navSlotsClass, sidebarFooterClass } from './styles';
import { Slot } from '../core/panelHost';

type UserArea = DashboardArea | AccountArea;

export interface UserSidebarProps {
    readonly model: AppLayoutModel;
    readonly area: UserArea;
    readonly brand: ReactNode;
    readonly search: ReactNode;
    readonly onCloseDrawer: () => void;
}

/**
 * The user-facing sidebar of the Stitch dashboard and account screens: the wordmark, the
 * Dashboard / Administration / Account links with the administrator's own in his order, the
 * "Everywhere" links, and the user menu + theme toggle footer. The account area's navigation is
 * the integrated AccountSubNav drawn by the account pages, so the sidebar draws no account-scope
 * links there (custom or extension screens; they would duplicate the sub-navigation). The
 * `nav.items.*` and `account.navigation.*` slots still render here, where the design draws
 * navigation, so extensions hooked around the account navigation keep mounting.
 */
export function UserSidebar({ model, area, brand, search, onCloseDrawer }: UserSidebarProps) {
    const { t } = useT('shell');
    const { primary, custom, everywhere } = useUserAreaNavigation(model, area);

    return (
        <>
            <div className='flex flex-col gap-xl'>
                <SidebarHeader brand={brand} search={search} onCloseDrawer={onCloseDrawer} />
                <nav aria-label={t('nav_primary')} className='flex flex-col gap-md'>
                    <div className={navSlotsClass}>
                        <Slot name='nav.items.before' />
                    </div>
                    <PrimaryNavList entries={primary} />
                    <div className={navSlotsClass}>
                        <Slot name='nav.items.after' />
                    </div>
                    {area.kind === 'account' ? (
                        <>
                            <div className={navSlotsClass}>
                                <Slot name='account.navigation.before' />
                            </div>
                            <div className={navSlotsClass}>
                                <Slot name='account.navigation.after' />
                            </div>
                        </>
                    ) : (
                        custom.map((category) => (
                            <CustomCategoryBlock key={category.id} category={category} variant='user' />
                        ))
                    )}
                    <EverywhereLinks categories={everywhere} variant='user' />
                </nav>
            </div>
            <div className={sidebarFooterClass}>
                <UserMenu model={model} variant='full' />
                <SchemeToggle model={model} />
            </div>
        </>
    );
}
