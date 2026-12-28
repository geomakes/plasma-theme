import { describe, expect, test } from 'vitest';
import { isFolderOpen, pruneOpenFolders, setAllFoldersOpen } from './folderOpenState';
import type { ServerFolder } from './folderTree';

function folder(id: number, parentId: number | null = null, children: readonly ServerFolder[] = []): ServerFolder {
    return {
        id,
        parent_id: parentId,
        name: `Folder ${id}`,
        slug: null,
        color: '#bd93f9',
        sort_order: 0,
        children,
        servers: [],
        server_count: 0,
    };
}

const child = folder(2, 1);
const grandchild = folder(4, 2);
const nested = folder(2, 1, [grandchild]);
const root = folder(1, null, [nested]);
const other = folder(3);
const tree = [root, other];

describe('folderOpenState', () => {
    test('top-level folders start open and nested folders start closed', () => {
        expect(isFolderOpen({}, root)).toBe(true);
        expect(isFolderOpen({}, child)).toBe(false);
        expect(isFolderOpen({}, nested)).toBe(false);
        expect(isFolderOpen({}, grandchild)).toBe(false);
    });

    test('an explicit toggle wins over the default', () => {
        expect(isFolderOpen({ 1: false }, root)).toBe(false);
        expect(isFolderOpen({ 2: true }, nested)).toBe(true);
    });

    test('setAllFoldersOpen sets every folder at every depth', () => {
        expect(setAllFoldersOpen(tree, false)).toEqual({ 1: false, 2: false, 3: false, 4: false });
        expect(setAllFoldersOpen(tree, true)).toEqual({ 1: true, 2: true, 3: true, 4: true });
    });

    test('pruneOpenFolders drops folders that vanished and keeps the rest', () => {
        const open = { 1: false, 2: true, 9: true };
        expect(pruneOpenFolders(open, tree)).toEqual({ 1: false, 2: true });
        expect(pruneOpenFolders(open, tree)).not.toBe(open);
    });

    test('pruneOpenFolders returns the same state when every folder still exists', () => {
        const open = { 1: false, 2: true };
        expect(pruneOpenFolders(open, tree)).toBe(open);
        expect(pruneOpenFolders({}, [])).toEqual({});
    });
});
