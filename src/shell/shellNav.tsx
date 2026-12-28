import type { AppArea, AppLayoutModel } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { useAdminAreaNavigation, useServerAreaNavigation, useUserAreaNavigation } from './areaNavigation';
import {
    CustomCategoryBlock,
    EverywhereLinks,
    NavGroupBlock,
    PanelNavItems,
    NavSectionBlock,
    PrimaryNavList,
    navBlockClass,
    navCaptionClass,
    navListClassFor,
    type NavAppearance,
} from './SidebarNav';
import { navSlotsClass } from './styles';
import { cn } from '../ui/cn';
import { Slot } from '../core/panelHost';

/*
 * The navigation of the `topbar`, `rail` and `dock` shell styles. The data (and the slots) match
 * the sidebars exactly; only the item appearance changes. `compact` is passed to the slots in the
 * narrow rail/dock so extension components can draw a smaller version (the SDK's SlotPlacement).
 */

type VariantAppearance = Exclude<NavAppearance, 'sidebar'>;

function shellNavClass(appearance: VariantAppearance): string {
    if (appearance === 'rail')
        return 'plasma-shell-nav plasma-shell-nav-rail plasma-no-scrollbar flex min-h-0 w-full flex-1 flex-col items-center gap-xs overflow-y-auto';
    if (appearance === 'bar')
        return 'plasma-shell-nav plasma-shell-nav-bar plasma-no-scrollbar flex min-w-0 flex-1 items-center gap-xs overflow-x-auto';

    return 'plasma-shell-nav plasma-shell-nav-dock plasma-no-scrollbar flex min-w-0 items-center gap-xs overflow-x-auto';
}

function UserShellNav({
    model,
    area,
    appearance,
}: {
    readonly model: AppLayoutModel;
    readonly area: Extract<AppArea, { kind: 'dashboard' | 'account' }>;
    readonly appearance: VariantAppearance;
}) {
    const { t } = useT('shell');
    const { primary, custom, everywhere } = useUserAreaNavigation(model, area);
    const compact = appearance !== 'bar';

    return (
        <nav aria-label={t('nav_primary')} className={shellNavClass(appearance)}>
            <div className={navSlotsClass}>
                <Slot name='nav.items.before' compact={compact} />
            </div>
            <PrimaryNavList entries={primary} appearance={appearance} />
            <div className={navSlotsClass}>
                <Slot name='nav.items.after' compact={compact} />
            </div>
            {area.kind === 'account' ? (
                <>
                    <div className={navSlotsClass}>
                        <Slot name='account.navigation.before' compact={compact} />
                    </div>
                    <div className={navSlotsClass}>
                        <Slot name='account.navigation.after' compact={compact} />
                    </div>
                </>
            ) : (
                custom.map((category) => (
                    <CustomCategoryBlock key={category.id} category={category} variant='user' appearance={appearance} />
                ))
            )}
            <EverywhereLinks categories={everywhere} variant='user' appearance={appearance} />
        </nav>
    );
}

function AdminShellNav({
    area,
    appearance,
}: {
    readonly area: Extract<AppArea, { kind: 'admin' }>;
    readonly appearance: VariantAppearance;
}) {
    const { t } = useT('shell');
    const { groups, badges, everywhere } = useAdminAreaNavigation(area);
    const compact = appearance !== 'bar';

    return (
        <nav aria-label={t('nav_admin')} className={shellNavClass(appearance)}>
            <div className={navSlotsClass}>
                <Slot name='nav.items.before' compact={compact} />
            </div>
            <div className={navSlotsClass}>
                <Slot name='panel.navigation.before' compact={compact} />
            </div>
            {groups.map((group) => (
                <NavGroupBlock key={group.id} group={group} badges={badges} variant='admin' appearance={appearance} />
            ))}
            <EverywhereLinks categories={everywhere} variant='admin' appearance={appearance} />
            <div className={navSlotsClass}>
                <Slot name='panel.navigation.after' compact={compact} />
            </div>
            <div className={navSlotsClass}>
                <Slot name='nav.items.after' compact={compact} />
            </div>
        </nav>
    );
}

function ServerShellNav({
    area,
    appearance,
}: {
    readonly area: Extract<AppArea, { kind: 'server' }>;
    readonly appearance: VariantAppearance;
}) {
    const { t } = useT('shell');
    const { sections, badges, everywhere, adminLink } = useServerAreaNavigation(area);
    const compact = appearance !== 'bar';

    return (
        <nav aria-label={t('nav_server')} className={shellNavClass(appearance)}>
            <div className={navSlotsClass}>
                <Slot name='nav.items.before' compact={compact} />
            </div>
            <div className={navSlotsClass}>
                <Slot name='server.navigation.before' data={area.server} compact={compact} />
            </div>
            {sections.map((section) => (
                <NavSectionBlock key={section.id} section={section} badges={badges} appearance={appearance} />
            ))}
            <EverywhereLinks categories={everywhere} variant='server' appearance={appearance} />
            {adminLink !== null && (
                <div className={navBlockClass(appearance)}>
                    <p className={navCaptionClass(appearance)}>{t('server_groups_administration')}</p>
                    <ul role='list' className={navListClassFor(appearance)}>
                        <PanelNavItems items={[adminLink]} badges={badges} variant='server' appearance={appearance} />
                    </ul>
                </div>
            )}
            <div className={navSlotsClass}>
                <Slot name='server.navigation.after' data={area.server} compact={compact} />
            </div>
            <div className={navSlotsClass}>
                <Slot name='nav.items.after' compact={compact} />
            </div>
        </nav>
    );
}

/** The horizontal/rail/dock navigation of whichever area `layout.app` is rendering. */
export function ShellNav({
    model,
    area,
    appearance,
}: {
    readonly model: AppLayoutModel;
    readonly area: AppArea;
    readonly appearance: VariantAppearance;
}) {
    if (area.kind === 'server') return <ServerShellNav area={area} appearance={appearance} />;
    if (area.kind === 'admin') return <AdminShellNav area={area} appearance={appearance} />;

    return <UserShellNav model={model} area={area} appearance={appearance} />;
}

/** A quiet vertical divider between groups of controls in the rail and dock. */
export function ShellDivider({ className }: { readonly className?: string }) {
    return <span aria-hidden='true' className={cn('shrink-0 bg-light-outline dark:bg-dark-outline', className)} />;
}
