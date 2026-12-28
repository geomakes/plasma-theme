import { resolvePanelDestination, type PanelDestination } from '@pterodactyl/sdk';
import { resolveLinkTarget, type VisibleCategory, type VisibleLink } from '../core/navModel';
import { linkForTarget, type ResolvedLink } from './destinations';

/*
 * Administrator-managed Plasma links (`core/navModel`), resolved to the router destinations the
 * shell can draw, and filtered against the Panel navigation they would duplicate. The links stay
 * data-driven: their labels, icons and badges are delivered by the Panel.
 */

export interface ResolvedCustomLink {
    readonly link: VisibleLink;
    readonly target: ResolvedLink;
    /** The in-panel pathname, for duplicate checks; null for an external URL. */
    readonly pathname: string | null;
}

export interface ResolvedCustomCategory {
    readonly id: number;
    readonly label: string;
    readonly icon: string | null;
    readonly links: readonly ResolvedCustomLink[];
}

function targetPathname(target: ResolvedLink): string | null {
    if (target.kind === 'href') {
        if (target.external) return null;
        const [path] = target.href.split(/[?#]/);

        return path === undefined || path === '' ? '/' : path;
    }

    try {
        return resolvePanelDestination(target.destination).pathname;
    } catch {
        return null;
    }
}

export function resolveCustomLink(link: VisibleLink, serverId: string | null): ResolvedCustomLink | null {
    const target = resolveLinkTarget(link.url, serverId);
    if (target === null) return null;

    const resolved = linkForTarget(target);

    return { link, target: resolved, pathname: targetPathname(resolved) };
}

/** The visible categories with every link resolved; unresolvable URLs and empty categories are dropped. */
export function resolveCustomCategories(
    categories: readonly VisibleCategory[],
    serverId: string | null
): readonly ResolvedCustomCategory[] {
    return categories.flatMap((category) => {
        const links = category.links.flatMap((link) => {
            const resolved = resolveCustomLink(link, serverId);

            return resolved === null ? [] : [resolved];
        });

        return links.length > 0 ? [{ id: category.id, label: category.label, icon: category.icon, links }] : [];
    });
}

/**
 * Drops links whose in-panel path already exists in `seen` (the Panel links the design already
 * draws), plus repeats inside the custom links, so the default Plasma links never duplicate the
 * model's navigation. External links are always kept.
 */
export function filterSeenCustomLinks(
    categories: readonly ResolvedCustomCategory[],
    seen: ReadonlySet<string>
): readonly ResolvedCustomCategory[] {
    const taken = new Set(seen);

    return categories.flatMap((category) => {
        const links = category.links.filter((entry) => {
            if (entry.pathname === null) return true;
            if (taken.has(entry.pathname)) return false;
            taken.add(entry.pathname);

            return true;
        });

        return links.length > 0 ? [{ ...category, links }] : [];
    });
}

/** Every pathname kept in the categories, for de-duplicating a later scope against them. */
export function customPathnames(categories: readonly ResolvedCustomCategory[]): ReadonlySet<string> {
    const paths = new Set<string>();

    for (const category of categories) {
        for (const entry of category.links) {
            if (entry.pathname !== null) paths.add(entry.pathname);
        }
    }

    return paths;
}

/** Pathnames of the Panel destinations (used to seed the duplicate filter). */
export function destinationPaths(destinations: readonly PanelDestination[]): ReadonlySet<string> {
    const paths = new Set<string>();

    for (const destination of destinations) {
        try {
            paths.add(resolvePanelDestination(destination).pathname);
        } catch {
            // An extension screen that is not registered has no pathname yet; leave it out.
        }
    }

    return paths;
}
