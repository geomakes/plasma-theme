import type { SdkServer as Server } from '@pterodactyl/sdk';
import { isRecord } from '../core/records';

/*
 * The dashboard's folder tree and client-side matching rules. Pure functions so the same logic
 * drives the group headings, the move dialog and the tests. A server belongs to at most one folder
 * (the folder API moves it out of any other), so membership follows the folder's `servers` refs by
 * server UUID; numeric ids are only used when calling the folder-server endpoints.
 */

export interface FolderServerRef {
    readonly id: number;
    readonly uuid: string;
    readonly name: string;
    readonly sort_order: number;
}

export interface ServerFolder {
    readonly id: number;
    readonly parent_id: number | null;
    readonly name: string;
    readonly slug: string | null;
    readonly color: string;
    readonly sort_order: number;
    readonly children: readonly ServerFolder[];
    readonly servers: readonly FolderServerRef[];
    readonly server_count: number;
}

/** The colour swatches offered when creating a folder; the edit dialog also takes any hex. */
export const FOLDER_COLOURS = [
    '#bd93f9',
    '#8be9fd',
    '#50fa7b',
    '#f1fa8c',
    '#ffb86c',
    '#ff79c6',
    '#ff5555',
    '#a8aec7',
    '#644ac9',
    '#036a96',
] as const;

export const DEFAULT_FOLDER_COLOUR = '#bd93f9';

/** Link-name slug: lowercase, a-z 0-9 and single dashes. */
export function slugify(value: string): string {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
}

export interface FolderChoice {
    readonly folder: ServerFolder;
    readonly depth: number;
}

/** Every folder in display order with its nesting depth, for the move dialog. */
export function flattenFolders(folders: readonly ServerFolder[], depth = 0): readonly FolderChoice[] {
    return folders.flatMap((folder) => [{ folder, depth }, ...flattenFolders(folder.children, depth + 1)]);
}

/** The folder directly holding a server, or null for a server that is not in any folder. */
export function folderOfServer(folders: readonly ServerFolder[], serverUuid: string): ServerFolder | null {
    for (const { folder } of flattenFolders(folders)) {
        if (folder.servers.some((server) => server.uuid === serverUuid)) return folder;
    }

    return null;
}

interface AllocationAddress {
    readonly ip: string;
    readonly alias: string;
    readonly port: number;
}

function allocationAddresses(server: Server): readonly AllocationAddress[] {
    const allocations: unknown = server.attributes.relationships?.allocations;
    if (!isRecord(allocations) || !Array.isArray(allocations.data)) return [];

    return allocations.data.flatMap((entry): AllocationAddress[] => {
        if (!isRecord(entry) || !isRecord(entry.attributes)) return [];
        const { ip, ip_alias: alias, port } = entry.attributes;
        if (typeof ip !== 'string' || typeof port !== 'number') return [];

        return [{ ip: ip.toLowerCase(), alias: typeof alias === 'string' ? alias.toLowerCase() : '', port }];
    });
}

/** Server search: name, uuid prefix, exact identifier/internal id, IP, alias or port. */
export function serverMatches(server: Server, query: string): boolean {
    const needle = query.trim().toLowerCase();
    if (needle === '') return true;
    const { attributes } = server;

    if (attributes.name.toLowerCase().includes(needle)) return true;
    if (attributes.uuid.toLowerCase().startsWith(needle)) return true;
    if (attributes.identifier.toLowerCase() === needle) return true;
    if (String(attributes.internal_id) === needle) return true;

    return allocationAddresses(server).some(({ ip, alias, port }) => {
        const portText = String(port);

        return (
            ip.includes(needle) ||
            (alias !== '' && alias.includes(needle)) ||
            `${ip}:${portText}`.includes(needle) ||
            (needle.startsWith(':') && portText.startsWith(needle.slice(1)))
        );
    });
}

/**
 * Sorts items by a persisted id list. Ids missing from the list keep their API order after the
 * listed ones; ids no longer present in the items are ignored.
 */
export function applyOrder<T>(
    items: readonly T[],
    ids: readonly number[] | undefined,
    idOf: (item: T) => number
): readonly T[] {
    if (ids === undefined || ids.length === 0) return items;
    const rank = new Map(ids.map((id, index) => [id, index]));
    const fallback = ids.length;

    return [...items].sort((left, right) => (rank.get(idOf(left)) ?? fallback) - (rank.get(idOf(right)) ?? fallback));
}

/** Moves one item inside a list; out-of-range indices leave the list untouched. */
export function reorder<T>(items: readonly T[], fromIndex: number, toIndex: number): readonly T[] {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) {
        return items;
    }
    const next = [...items];
    const [moved] = next.splice(fromIndex, 1);
    if (moved === undefined) return items;
    next.splice(toIndex, 0, moved);

    return next;
}
