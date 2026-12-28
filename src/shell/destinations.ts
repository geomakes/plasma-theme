import { resolvePanelDestination, type CorePanelDestination, type PanelDestination } from '@pterodactyl/sdk';
import type { LinkTarget } from '../core/navModel';
import { stripTrailingSlashes } from '../core/paths';

/*
 * Custom links store free-form paths; the router navigates only to typed destinations. Known panel
 * routes map to their typed destination (so they navigate in place and show as active); anything
 * else stays a plain link that loads the page.
 */

const SERVER_PAGES = {
    '': '/server/$id',
    '/files': '/server/$id/files',
    '/databases': '/server/$id/databases',
    '/schedules': '/server/$id/schedules',
    '/users': '/server/$id/users',
    '/backups': '/server/$id/backups',
    '/network': '/server/$id/network',
    '/startup': '/server/$id/startup',
    '/settings': '/server/$id/settings',
    '/activity': '/server/$id/activity',
} as const;

const STATIC_PAGES = {
    '/': '/',
    '/account': '/account',
    '/account/api': '/account/api',
    '/account/ssh': '/account/ssh',
    '/account/activity': '/account/activity',
    '/panel': '/panel',
} as const;

function hasKey<T extends object>(record: T, key: string): key is Extract<keyof T, string> {
    return Object.prototype.hasOwnProperty.call(record, key);
}

const SERVER_PATH = /^\/server\/([^/]+)(\/[a-z]+)?\/?$/;

/** Links are free text: a malformed escape such as `%zz` must not throw while the shell renders. */
function decodedSegment(segment: string | undefined): string | null {
    if (segment === undefined) return null;
    try {
        return decodeURIComponent(segment);
    } catch {
        return null;
    }
}

export function coreDestinationForPath(pathname: string): CorePanelDestination | null {
    const normalized = pathname.length > 1 ? stripTrailingSlashes(pathname) : pathname;

    if (hasKey(STATIC_PAGES, normalized)) return { to: STATIC_PAGES[normalized] };

    const match = SERVER_PATH.exec(normalized);
    const id = decodedSegment(match?.[1]);
    const page = match?.[2] ?? '';

    if (id !== null && hasKey(SERVER_PAGES, page)) {
        return { to: SERVER_PAGES[page], params: { id } };
    }

    return null;
}

export type ResolvedLink =
    | { readonly kind: 'route'; readonly destination: PanelDestination }
    | { readonly kind: 'href'; readonly href: string; readonly external: boolean };

/** How the shell renders a resolved custom link. */
export function linkForTarget(target: LinkTarget): ResolvedLink {
    if (target.kind === 'screen') {
        const destination: PanelDestination = {
            extension: target.extension,
            screen: target.screen,
            ...(target.serverId === null ? {} : { params: { id: target.serverId } }),
        };

        return isRegisteredScreen(destination)
            ? { kind: 'route', destination }
            : { kind: 'href', href: target.fallbackPath, external: false };
    }
    if (target.kind === 'external') return { kind: 'href', href: target.href, external: true };

    const destination = coreDestinationForPath(target.pathname);

    return destination === null
        ? { kind: 'href', href: target.pathname, external: false }
        : { kind: 'route', destination };
}

/** The router throws on a screen no extension registered (e.g. a disabled one); such links load the path. */
export function isRegisteredScreen(destination: PanelDestination): boolean {
    try {
        resolvePanelDestination(destination);

        return true;
    } catch {
        return false;
    }
}
