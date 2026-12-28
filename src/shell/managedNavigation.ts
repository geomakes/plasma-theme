import type { AppLayoutLink, NavItem } from '@pterodactyl/sdk/theme';
import type { ResolvedCustomCategory, ResolvedCustomLink } from './customNavigation';
import { destinationPathname, serverCategoryGroup, type NavGroup } from './navigationGroups';

/*
 * The administrator's links decide what the navigation shows: which panel pages, in which order and
 * category, and under which name and icon. A row that points at a panel page places that page; any
 * other row is a custom link. A page the defaults cover (`DefaultNavigation::groups` in PHP) with no
 * row left was disabled or deleted, so it is not drawn; pages the defaults never covered, such as
 * other extensions' screens, always stay.
 */

/** Label and icon of the default row of each panel page; the panel's own (translated) ones stand for them. */
const DEFAULT_ROWS: Readonly<Record<string, readonly [label: string, icon: string]>> = {
    '/': ['Servers', 'server'],
    '/account': ['Account', 'user-circle'],
    '/account/api': ['API Credentials', 'key'],
    '/account/ssh': ['SSH Keys', 'lock'],
    '/account/activity': ['Activity', 'line-chart'],
    'server/dashboard': ['Dashboard', 'tachometer'],
    server: ['Console', 'terminal'],
    'server/files': ['Files', 'folder-open'],
    'server/databases': ['Databases', 'table'],
    'server/backups': ['Backups', 'cloud-upload'],
    'server/schedules': ['Schedules', 'calendar'],
    'server/network': ['Network', 'globe'],
    'server/startup': ['Startup', 'rocket'],
    'server/users': ['Users', 'users'],
    'server/activity': ['Activity', 'line-chart'],
    'server/settings': ['Settings', 'sliders'],
};

/** The account page is the only one with two default rows: "Account" (dashboard) and "Profile". */
const PROFILE_LABEL = 'Profile';

function rowKey(pathname: string): string {
    return pathname.replace(/^\/server\/[^/]+/, 'server');
}

/** Whether the default links cover this page, so its missing row means "hidden". */
export function isManagedPath(pathname: string | null): boolean {
    return pathname !== null && Object.hasOwn(DEFAULT_ROWS, rowKey(pathname));
}

export interface RowOverrides {
    /** The administrator's name for the page, or null while it is the default one. */
    readonly label: string | null;
    readonly icon: string | null;
}

export function rowOverrides({ link, pathname }: ResolvedCustomLink): RowOverrides {
    const [label, icon] = DEFAULT_ROWS[rowKey(pathname ?? '')] ?? ['', ''];
    const defaultLabel = link.label === label || (pathname === '/account' && link.label === PROFILE_LABEL);

    return {
        label: defaultLabel || link.label.trim() === '' ? null : link.label,
        icon: link.icon === null || link.icon === icon ? null : link.icon,
    };
}

export type NavEntry<Page> =
    | { readonly kind: 'page'; readonly page: Page; readonly icon: string | null }
    | { readonly kind: 'custom'; readonly entry: ResolvedCustomLink };

export interface NavSection {
    readonly id: string;
    readonly label: string;
    readonly icon: string | null;
    readonly entries: readonly NavEntry<NavItem>[];
}

function pageEntry<Page extends { readonly label: string }>(page: Page, row: ResolvedCustomLink): NavEntry<Page> {
    const { label, icon } = rowOverrides(row);

    return { kind: 'page', page: label === null ? page : { ...page, label }, icon };
}

/**
 * The server navigation as the administrator arranged it. With no server rows (still loading, failed
 * request or an empty scope) the design's own groups stand, so the menu is never empty.
 */
export function arrangeServerNavigation(
    items: readonly NavItem[],
    categories: readonly ResolvedCustomCategory[],
    designGroups: readonly NavGroup[],
    otherLabel: string
): readonly NavSection[] {
    if (categories.length === 0) {
        return designGroups.map(({ id, label, items: pages }) => ({
            id,
            label,
            icon: null,
            entries: pages.map((page) => ({ kind: 'page', page, icon: null })),
        }));
    }

    const byPath = new Map(items.map((item) => [destinationPathname(item.destination), item] as const));
    const placed = new Set<NavItem>();
    const sections = categories.map((category): NavSection => {
        const groupId = serverCategoryGroup(category.label);
        // A default category keeps the design's translated caption and has no icon.
        const design = designGroups.find((group) => group.id === groupId);
        const entries = category.links.flatMap((row): NavEntry<NavItem>[] => {
            const item = row.pathname === null ? undefined : byPath.get(row.pathname);
            if (item === undefined) return isManagedPath(row.pathname) ? [] : [{ kind: 'custom', entry: row }];
            if (placed.has(item)) return [];
            placed.add(item);

            return [pageEntry(item, row)];
        });

        return {
            id: `category-${category.id}`,
            label: design?.label ?? category.label,
            icon: design === undefined ? category.icon : null,
            entries,
        };
    });
    const others = items.filter((item) => !placed.has(item) && !isManagedPath(destinationPathname(item.destination)));
    if (others.length > 0) {
        sections.push({
            id: 'other',
            label: otherLabel,
            icon: null,
            entries: others.map((page) => ({ kind: 'page', page, icon: null })),
        });
    }

    return sections.filter(({ entries }) => entries.length > 0);
}

export interface ArrangedPages<Page> {
    readonly entries: readonly NavEntry<Page>[];
    /** The named categories, drawn as their own blocks after the list. */
    readonly categories: readonly ResolvedCustomCategory[];
}

/**
 * A flat list of pages (the dashboard's primary links, the account tabs) as the administrator
 * arranged it: his rows in order, and each page the defaults do not cover right after the page that
 * precedes it in the design.
 */
export function arrangePages<Page extends { readonly label: string }>(
    pages: readonly { readonly pathname: string; readonly page: Page }[],
    categories: readonly ResolvedCustomCategory[]
): ArrangedPages<Page> {
    if (categories.length === 0) {
        return { entries: pages.map(({ page }) => ({ kind: 'page', page, icon: null })), categories: [] };
    }

    const placed = new Map<string, NavEntry<Page>>();
    const entries: { readonly pathname: string | null; readonly entry: NavEntry<Page> }[] = [];
    const place = (row: ResolvedCustomLink): boolean => {
        const match = pages.find(({ pathname }) => pathname === row.pathname);
        if (match === undefined) return false;
        if (!placed.has(match.pathname)) {
            const entry = pageEntry(match.page, row);
            placed.set(match.pathname, entry);
            entries.push({ pathname: match.pathname, entry });
        }

        return true;
    };
    const blocks = categories.flatMap((category): ResolvedCustomCategory[] => {
        const rest = category.links.filter((row) => !place(row));
        if (category.label !== '') return rest.length === 0 ? [] : [{ ...category, links: rest }];
        for (const row of rest) entries.push({ pathname: null, entry: { kind: 'custom', entry: row } });

        return [];
    });

    pages.forEach(({ pathname, page }, index) => {
        if (placed.has(pathname) || isManagedPath(pathname)) return;
        const before = pages.slice(0, index).map((other) => other.pathname);
        const at = Math.max(-1, ...before.map((other) => entries.findIndex((entry) => entry.pathname === other)));
        entries.splice(at + 1, 0, { pathname, entry: { kind: 'page', page, icon: null } });
    });

    return { entries: entries.map(({ entry }) => entry), categories: blocks };
}

/** The dashboard's primary links with the pathname each one opens. */
export function primaryPages(links: readonly AppLayoutLink[]) {
    return links.map((page) => ({ pathname: destinationPathname(page.destination) ?? '', page }));
}
