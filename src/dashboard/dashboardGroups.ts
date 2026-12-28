import type { ServerListItem } from '@pterodactyl/sdk/theme';
import { orderBucket, type OrderMap } from './dashboardOrder';
import { applyOrder, type ServerFolder } from './folderTree';

/*
 * Groups the loaded server page by the visitor's Plasma folders. The folder API returns the whole
 * tree with its server refs; a server is in at most one folder, so every card lands in exactly one
 * node: a folder (with its subfolders nested as `children`, in sibling order) or the built-in
 * Ungrouped group. The built-in group only exists when it has servers or there are no folders.
 */

export type ServerGroupKind = 'folder' | 'ungrouped';

export interface ServerGroup {
    readonly key: string;
    readonly kind: ServerGroupKind;
    /** The folder of a folder group; null for the built-in groups. */
    readonly folder: ServerFolder | null;
    /** The folder's own name; null when the view translates the built-in label. */
    readonly label: string | null;
    readonly servers: readonly ServerListItem[];
    /** Nested subfolder groups in display order; empty for Ungrouped and leaf folders. */
    readonly children: readonly ServerGroup[];
}

/** Siblings in display order: the visitor's saved folder order overlaid on the API order. */
function orderedSiblings(
    folders: readonly ServerFolder[],
    order: OrderMap,
    parentId: number | null
): readonly ServerFolder[] {
    return applyOrder(folders, order[orderBucket(parentId)], (folder) => folder.id);
}

export function groupServers(
    items: readonly ServerListItem[],
    folders: readonly ServerFolder[],
    order: OrderMap
): readonly ServerGroup[] {
    if (items.length === 0) return [];

    const holders = new Map<string, number>();
    const indexFolders = (siblings: readonly ServerFolder[]): void => {
        for (const folder of siblings) {
            for (const ref of folder.servers) holders.set(ref.uuid, folder.id);
            indexFolders(folder.children);
        }
    };
    indexFolders(folders);

    const byFolder = new Map<number, ServerListItem[]>();
    const ungrouped: ServerListItem[] = [];
    for (const item of items) {
        const folderId = holders.get(item.server.attributes.uuid);
        if (folderId === undefined) {
            ungrouped.push(item);
            continue;
        }
        const members = byFolder.get(folderId);
        if (members === undefined) byFolder.set(folderId, [item]);
        else members.push(item);
    }

    const buildGroups = (siblings: readonly ServerFolder[], parentId: number | null): readonly ServerGroup[] =>
        orderedSiblings(siblings, order, parentId).map((folder) => ({
            key: `folder:${folder.id}`,
            kind: 'folder',
            folder,
            label: folder.name,
            servers: byFolder.get(folder.id) ?? [],
            children: buildGroups(folder.children, folder.id),
        }));

    // Empty folders stay visible so they can be renamed or deleted; the built-in group only exists
    // when it has servers (or when there are no folders at all, which is the plain list case).
    const groups: ServerGroup[] = [...buildGroups(folders, null)];
    if (ungrouped.length > 0 || groups.length === 0) {
        groups.push({
            key: 'ungrouped',
            kind: 'ungrouped',
            folder: null,
            label: null,
            servers: ungrouped,
            children: [],
        });
    }

    return groups;
}
