import { resolvePanelDestination, type PanelDestination } from '@pterodactyl/sdk';
import type { NavItem } from '@pterodactyl/sdk/theme';
import { EXTENSION_ID } from '../core/extension';

/*
 * The Stitch sidebars draw the Panel's own navigation in design groups (`Overview`,
 * `Configuration`, `Management`, `Access & Logs` on a server; `Basic Administration`,
 * `Management`, `Service Management` in the admin area). The groups are matched by the nav
 * item's id first and its delivered label second, so a renamed or differently-slugged screen still
 * lands in its section; anything unknown goes to a last "other" group.
 */

export interface NavGroup {
    readonly id: string;
    readonly label: string;
    readonly items: readonly NavItem[];
}

interface GroupDefinition {
    readonly id: string;
    readonly labelKey: string;
    readonly ids: readonly string[];
    /** Lower-case labels of the Panel items that belong here when their id is not one we know. */
    readonly labels: readonly string[];
}

const SERVER_GROUPS: readonly GroupDefinition[] = [
    {
        id: 'overview',
        labelKey: 'server_groups_overview',
        ids: ['dashboard', 'index'],
        labels: ['dashboard', 'overview', 'console'],
    },
    {
        id: 'configuration',
        labelKey: 'server_groups_configuration',
        ids: ['schedules', 'network', 'startup', 'settings'],
        labels: ['configuration', 'schedules', 'network', 'startup', 'settings'],
    },
    {
        id: 'management',
        labelKey: 'server_groups_management',
        ids: ['files', 'databases', 'backups'],
        labels: ['management', 'files', 'databases', 'backups'],
    },
    {
        id: 'access',
        labelKey: 'server_groups_access',
        ids: ['users', 'activity'],
        labels: ['access & logs', 'access', 'users', 'activity'],
    },
];

const ADMIN_GROUPS: readonly GroupDefinition[] = [
    {
        id: 'basic',
        labelKey: 'admin_groups_basic',
        ids: ['index', 'theme-editor', 'settings', 'activity', 'extensions', 'themes', 'api'],
        labels: [
            'overview',
            'theme editor',
            'settings',
            'activity',
            'extensions',
            'themes',
            'api keys',
            'application api',
        ],
    },
    {
        id: 'management',
        labelKey: 'admin_groups_management',
        ids: ['databases', 'locations', 'nodes', 'servers', 'users', 'tags'],
        labels: ['management', 'database hosts', 'databases', 'locations', 'nodes', 'servers', 'users', 'tags'],
    },
    {
        id: 'service',
        labelKey: 'admin_groups_service',
        ids: ['mounts', 'eggs'],
        labels: ['service management', 'mounts', 'eggs', 'nests'],
    },
];

/** The default Plasma link categories (`DefaultNavigation::groups`) and the design group they belong to. */
const SERVER_CATEGORY_GROUPS: Readonly<Record<string, string>> = {
    overview: 'overview',
    configuration: 'configuration',
    management: 'management',
    'access & logs': 'access',
};

export function lowerLabel(label: string): string {
    return label.trim().toLocaleLowerCase();
}

function groupItems(
    items: readonly NavItem[],
    definitions: readonly GroupDefinition[],
    translate: (key: string) => string,
    otherKey: string
): readonly NavGroup[] {
    const claimed = new Set<NavItem>();
    const groups: NavGroup[] = [];

    for (const definition of definitions) {
        const matched = items.filter(
            (item) =>
                !claimed.has(item) &&
                (definition.ids.includes(item.id) || definition.labels.includes(lowerLabel(item.label)))
        );
        if (matched.length === 0) continue;

        for (const item of matched) claimed.add(item);
        const ordered = [...matched].sort((a, b) => {
            const rankA = definition.ids.indexOf(a.id);
            const rankB = definition.ids.indexOf(b.id);
            const orderA = rankA === -1 ? definition.ids.length + items.indexOf(a) : rankA;
            const orderB = rankB === -1 ? definition.ids.length + items.indexOf(b) : rankB;

            return orderA - orderB;
        });
        groups.push({ id: definition.id, label: translate(definition.labelKey), items: ordered });
    }

    const other = items.filter((item) => !claimed.has(item));
    if (other.length > 0) groups.push({ id: 'other', label: translate(otherKey), items: other });

    return groups;
}

/** The server sidebar's sections, in the Stitch order. */
export function groupServerNavigation(
    items: readonly NavItem[],
    translate: (key: string) => string
): readonly NavGroup[] {
    return groupItems(items, SERVER_GROUPS, translate, 'server_groups_other');
}

/** The admin sidebar's sections, in the Stitch order. */
export function groupAdminNavigation(
    items: readonly NavItem[],
    translate: (key: string) => string
): readonly NavGroup[] {
    return groupItems(items, ADMIN_GROUPS, translate, 'admin_groups_other');
}

/** The design group a Plasma link category belongs to, by its default label; undefined for custom names. */
export function serverCategoryGroup(label: string): string | undefined {
    return SERVER_CATEGORY_GROUPS[lowerLabel(label)];
}

/** The in-panel pathname of a destination, or null when it cannot be resolved (unregistered screen). */
export function destinationPathname(destination: PanelDestination): string | null {
    try {
        return resolvePanelDestination(destination).pathname;
    } catch {
        return null;
    }
}

/**
 * The Plasma server overview (`/server/<id>/dashboard`) is an extension screen without a nav
 * entry, so the shell adds it to the Overview group itself. Skipped when the Panel already lists
 * a destination with that pathname.
 */
export function serverDashboardItem(identifier: string, label: string): NavItem {
    return {
        id: 'dashboard',
        label,
        destination: { extension: EXTENSION_ID, screen: 'dashboard', params: { id: identifier } },
        icon: 'gauge',
        group: null,
        order: -1,
        exact: true,
        extensionId: EXTENSION_ID,
    };
}

export function addServerDashboard(items: readonly NavItem[], dashboard: NavItem | null): readonly NavItem[] {
    if (dashboard === null) return items;

    const pathname = destinationPathname(dashboard.destination);
    if (pathname !== null && items.some((item) => destinationPathname(item.destination) === pathname)) return items;

    return [dashboard, ...items];
}
