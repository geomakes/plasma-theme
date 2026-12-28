import { flattenFolders, type ServerFolder } from './folderTree';

/*
 * The dashboard's folder open/closed state, keyed by folder id so a data refetch keeps the
 * visitor's toggles. Defaults: top-level folders start expanded and nested subfolders start
 * collapsed; folders that vanished from the tree are dropped from the state.
 */

export type FolderOpenState = Readonly<Record<number, boolean>>;

export function isFolderOpen(open: FolderOpenState, folder: ServerFolder): boolean {
    return open[folder.id] ?? folder.parent_id === null;
}

/** Every folder set to the same state, nested ones included (the toggle-all target). */
export function setAllFoldersOpen(folders: readonly ServerFolder[], open: boolean): FolderOpenState {
    return Object.fromEntries(flattenFolders(folders).map(({ folder }) => [folder.id, open]));
}

export function pruneOpenFolders(open: FolderOpenState, folders: readonly ServerFolder[]): FolderOpenState {
    const ids = new Set(flattenFolders(folders).map(({ folder }) => folder.id));
    const entries = Object.entries(open).filter(([id]) => ids.has(Number(id)));

    return entries.length === Object.keys(open).length ? open : Object.fromEntries(entries);
}
