/*
 * The visitor's dashboard order, kept on this device under Plasma-prefixed keys (the reference
 * persisted the same kind of order in localStorage): the backend folder API has no reorder
 * endpoint, so order is applied on top of the API list per folder list.
 */

export type OrderKind = 'servers' | 'folders';
export type OrderMap = Readonly<Record<string, readonly number[]>>;

export function dashboardOrderKey(userUuid: string, kind: OrderKind): string {
    return `plasma:${userUuid}:dashboard_${kind}`;
}

function storage(): Storage | null {
    try {
        return window.localStorage;
    } catch {
        return null;
    }
}

function isIdList(value: unknown): value is readonly number[] {
    return Array.isArray(value) && value.every((entry) => typeof entry === 'number' && Number.isFinite(entry));
}

/** The stored `{listKey: ids}` map; malformed values are dropped rather than trusted. */
export function parseOrderMap(raw: string | null): OrderMap {
    if (raw === null || raw === '') return {};
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return {};
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};

    const entries = Object.entries(parsed).flatMap(([listKey, ids]): [string, readonly number[]][] =>
        isIdList(ids) ? [[listKey, ids]] : []
    );

    return Object.fromEntries(entries);
}

export function readOrderMap(userUuid: string, kind: OrderKind): OrderMap {
    return parseOrderMap(storage()?.getItem(dashboardOrderKey(userUuid, kind)) ?? null);
}

export function writeOrderMap(userUuid: string, kind: OrderKind, order: OrderMap): void {
    try {
        storage()?.setItem(dashboardOrderKey(userUuid, kind), JSON.stringify(order));
    } catch {
        // Private modes can refuse storage; the in-memory order still applies for this page.
    }
}

/** The bucket key of an order list: the root view or one folder's own list. */
export function orderBucket(folderId: number | null): string {
    return folderId === null ? 'root' : `folder:${folderId}`;
}

export type DashboardView = 'grid' | 'list';

const VIEW_KEY = 'plasma_dashboard_view';

export function readDashboardView(): DashboardView {
    return storage()?.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid';
}

export function writeDashboardView(view: DashboardView): void {
    try {
        storage()?.setItem(VIEW_KEY, view);
    } catch {
        // Storage unavailable: the toggle still works for this page.
    }
}
