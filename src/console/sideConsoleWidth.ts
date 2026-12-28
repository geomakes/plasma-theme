import { stripTrailingSlashes } from '../core/paths';

/*
 * Side console geometry (resizable 280-720px). The provider setting is the width
 * until the visitor drags the edge; that choice is remembered on this device.
 */

export const SIDE_CONSOLE_MIN_WIDTH = 280;
export const SIDE_CONSOLE_MAX_WIDTH = 720;
export const SIDE_CONSOLE_DEFAULT_WIDTH = 380;

const WIDTH_STORAGE_KEY = 'plasma_side_console_width';

/** Whole pixels inside 280-720; unusable values fall back to the provider's configured width. */
export function clampSideConsoleWidth(width: number, fallback = SIDE_CONSOLE_DEFAULT_WIDTH): number {
    if (!Number.isFinite(width)) return clampSideConsoleWidth(fallback);

    return Math.min(SIDE_CONSOLE_MAX_WIDTH, Math.max(SIDE_CONSOLE_MIN_WIDTH, Math.round(width)));
}

function storage(): Storage | null {
    try {
        return window.localStorage;
    } catch {
        return null;
    }
}

/** The width the visitor last dragged to, if any and still inside the range. */
export function readStoredSideConsoleWidth(): number | null {
    const stored = storage()?.getItem(WIDTH_STORAGE_KEY);
    if (stored === null || stored === undefined) return null;
    const parsed = Number(stored);

    return Number.isFinite(parsed) ? clampSideConsoleWidth(parsed) : null;
}

export function storeSideConsoleWidth(width: number): void {
    try {
        storage()?.setItem(WIDTH_STORAGE_KEY, String(clampSideConsoleWidth(width)));
    } catch {
        // Private modes can refuse storage; the in-memory width still applies.
    }
}

const OPEN_COOKIE = 'plasma_side_console_open';
const OPEN_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** The visitor's open/closed choice from the cookie; null when they never toggled it. */
export function readSideConsoleOpen(): boolean | null {
    if (typeof document === 'undefined') return null;
    const match = new RegExp(`(?:^|;\\s*)${OPEN_COOKIE}=([^;]+)`).exec(document.cookie);
    if (match === null || match[1] === undefined) return null;

    return match[1] === '1';
}

export function storeSideConsoleOpen(open: boolean): void {
    if (typeof document === 'undefined') return;
    document.cookie = `${OPEN_COOKIE}=${open ? '1' : '0'}; Max-Age=${OPEN_COOKIE_MAX_AGE}; Path=/; SameSite=Lax`;
}

/** The console page is the server's root route; the overview extension screen is `/dashboard`. */
export function isConsoleRoute(pathname: string, identifier: string): boolean {
    const base = `/server/${identifier}`;
    const normalized = pathname.length > 1 ? stripTrailingSlashes(pathname) : pathname;

    return normalized === base;
}
