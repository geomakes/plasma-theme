import type {
    AccountArea,
    AdminArea,
    AppLayoutLink,
    AppLayoutModel,
    DashboardArea,
    NavItem,
    ServerArea,
} from '@pterodactyl/sdk/theme';
import { EXTENSION_ID } from '../core/extension';
import { screenBadgeRules, visibleNavigation, type ScreenBadgeRule } from '../core/navModel';
import { useT } from '../i18n';
import { primaryAddressOf } from '../overview/serverState';
import {
    customPathnames,
    destinationPaths,
    filterSeenCustomLinks,
    resolveCustomCategories,
    type ResolvedCustomCategory,
} from './customNavigation';
import { isRegisteredScreen } from './destinations';
import {
    addServerDashboard,
    groupAdminNavigation,
    groupServerNavigation,
    serverDashboardItem,
    type NavGroup,
} from './navigationGroups';
import {
    arrangePages,
    arrangeServerNavigation,
    primaryPages,
    type NavEntry,
    type NavSection,
} from './managedNavigation';
import { usePlasmaLinks } from './plasmaLinks';
import { serverSidebarStatus, type SidebarStatus } from './serverStatus';

/*
 * The navigation data of each `layout.app` area, shared by the sidebars and the other shell styles
 * (`topbar`, `rail`, `dock`). The rules for custom links, duplicate filtering, the admin Theme
 * Editor screen and the server's implicit Dashboard live here once, so every shell renders the
 * exact same navigation.
 */

export interface UserAreaNavigation {
    /** Dashboard, Administration and Account with the administrator's order, names and links. */
    readonly primary: readonly NavEntry<AppLayoutLink>[];
    readonly custom: readonly ResolvedCustomCategory[];
    readonly everywhere: readonly ResolvedCustomCategory[];
}

/** User-facing area (dashboard or account): primary links, dashboard custom links and Everywhere links. */
export function useUserAreaNavigation(model: AppLayoutModel, area: DashboardArea | AccountArea): UserAreaNavigation {
    const { t } = useT('shell');
    const links = usePlasmaLinks();
    const primary: AppLayoutLink[] = [...model.links];

    if (model.user.rootAdmin && !primary.some((link) => link.id === 'admin')) {
        primary.push({
            id: 'admin',
            label: t('nav_administration'),
            destination: { to: '/panel' },
            exact: false,
            icon: 'shield',
        });
    }

    const pages = primaryPages(primary);
    const arranged = arrangePages(pages, resolveCustomCategories(visibleNavigation(links, 'dashboard', []), null));
    // The account pages draw their own tabs; the sidebar keeps only the panel's links there.
    const isAccount = area.kind === 'account';
    const entries = isAccount ? arranged.entries.filter(({ kind }) => kind === 'page') : arranged.entries;
    const custom = isAccount ? [] : filterSeenCustomLinks(arranged.categories, new Set());
    const everywhere = filterSeenCustomLinks(
        resolveCustomCategories(visibleNavigation(links, 'always', []), null),
        new Set([
            ...pages.map(({ pathname }) => pathname),
            ...entries.flatMap((entry) => (entry.kind === 'custom' ? (entry.entry.pathname ?? []) : [])),
            ...customPathnames(custom),
        ])
    );

    return { primary: entries, custom, everywhere };
}

export interface AdminAreaNavigation {
    readonly groups: readonly NavGroup[];
    readonly badges: ReadonlyMap<string, ScreenBadgeRule>;
    readonly everywhere: readonly ResolvedCustomCategory[];
}

/** Admin area: the grouped Panel items (plus the Theme Editor screen when the Panel omits it). */
export function useAdminAreaNavigation(area: AdminArea): AdminAreaNavigation {
    const { t } = useT('shell');
    const links = usePlasmaLinks();
    const items: NavItem[] = [...area.nav.items];

    if (
        isRegisteredScreen({ extension: EXTENSION_ID, screen: 'theme-editor' }) &&
        !items.some((item) => item.extensionId === EXTENSION_ID && item.id === 'theme-editor')
    ) {
        items.push({
            id: 'theme-editor',
            label: t('menu_theme_editor'),
            destination: { extension: EXTENSION_ID, screen: 'theme-editor' },
            icon: 'palette',
            group: null,
            order: items.length,
            exact: false,
            extensionId: EXTENSION_ID,
        });
    }

    const groups = groupAdminNavigation(items, t);
    const seen = destinationPaths(items.map((item) => item.destination));
    const everywhere = filterSeenCustomLinks(
        resolveCustomCategories(visibleNavigation(links, 'always', []), null),
        seen
    );

    return { groups, badges: new Map(), everywhere };
}

export interface ServerAreaNavigation {
    readonly sections: readonly NavSection[];
    readonly badges: ReadonlyMap<string, ScreenBadgeRule>;
    readonly everywhere: readonly ResolvedCustomCategory[];
    readonly adminLink: NavItem | null;
    readonly status: SidebarStatus;
    readonly address: string | null;
}

/** Server area: the grouped server navigation, its custom links and the status shown in the header. */
export function useServerAreaNavigation(area: ServerArea): ServerAreaNavigation {
    const { t } = useT('shell');
    const links = usePlasmaLinks();
    const granted = area.server.meta?.user_permissions ?? [];
    const badges = screenBadgeRules(links, 'server');

    const dashboard = serverDashboardItem(area.identifier, t('nav_dashboard'));
    const items = addServerDashboard(area.nav.items, isRegisteredScreen(dashboard.destination) ? dashboard : null);
    const custom = resolveCustomCategories(visibleNavigation(links, 'server', granted), area.identifier);
    const sections = arrangeServerNavigation(items, custom, groupServerNavigation(items, t), t('server_groups_other'));
    const everywhere = filterSeenCustomLinks(
        resolveCustomCategories(visibleNavigation(links, 'always', []), area.identifier),
        new Set([
            ...destinationPaths([
                ...items.map((item) => item.destination),
                ...(area.adminLink === null ? [] : [area.adminLink.destination]),
            ]),
            ...customPathnames(custom),
        ])
    );

    return {
        sections,
        badges,
        everywhere,
        adminLink: area.adminLink,
        status: serverSidebarStatus(area, t),
        address: primaryAddressOf(area.server),
    };
}
