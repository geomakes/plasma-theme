import { createTestFileManager, createTestFileManagerEntry } from '@pterodactyl/sdk/testing';
import type { FileManagerEntry, FileManagerModel } from '@pterodactyl/sdk/theme';

/* Shared fixtures of the file manager specs: a manager model with inert actions and trash listings. */

export const SERVER_UUID = '11111111-1111-4111-8111-111111111111';
export const TRASH_URL = `/api/client/servers/${SERVER_UUID}/extensions/plasma-theme/trash`;
export const DELETE_URL = `/api/client/servers/${SERVER_UUID}/files/delete`;

const noop = () => undefined;
export const resolved = async () => undefined;

export function makeActions(overrides: Partial<FileManagerModel['actions']> = {}): FileManagerModel['actions'] {
    return {
        open: resolved,
        navigate: resolved,
        newFile: resolved,
        select: noop,
        refresh: resolved,
        createDirectory: resolved,
        rename: resolved,
        remove: resolved,
        copy: resolved,
        archive: resolved,
        extract: resolved,
        chmod: resolved,
        download: resolved,
        upload: resolved,
        move: resolved,
        cancelUpload: noop,
        clearUploads: noop,
        ...overrides,
    };
}

export function entry(overrides: Partial<FileManagerEntry> = {}): FileManagerEntry {
    return createTestFileManagerEntry(overrides);
}

export const ENTRIES: readonly FileManagerEntry[] = [
    entry({ name: 'plugins', kind: 'directory', size: 0, path: '/plugins', modifiedAt: '2026-01-01T00:00:00Z' }),
    entry({ name: 'alpha.txt', kind: 'file', size: 10, path: '/alpha.txt', modifiedAt: '2026-01-01T00:00:00Z' }),
    entry({ name: 'beta.txt', kind: 'file', size: 300, path: '/beta.txt', modifiedAt: '2026-03-01T00:00:00Z' }),
];

export function managerModel(overrides: Partial<FileManagerModel> = {}): FileManagerModel {
    return createTestFileManager({ actions: makeActions(), ...overrides });
}

export function trashFile(name: string, size: number | null = 2048): Record<string, unknown> {
    return {
        object: 'file_object',
        attributes: {
            name,
            mode: '-rw-r--r--',
            mode_bits: '0644',
            size,
            is_file: true,
            is_symlink: false,
            mimetype: 'text/plain',
            created_at: '2026-01-02T00:00:00Z',
            modified_at: '2026-01-02T00:00:00Z',
        },
    };
}

export function listing(...names: string[]): { object: string; data: Record<string, unknown>[] } {
    return { object: 'list', data: names.map((name) => trashFile(name)) };
}

/** What the panel's axios instance rejects with when the server answers an error status. */
export function httpFailure(status: number, data: unknown = {}): { response: { status: number; data: unknown } } {
    return { response: { status, data } };
}

export interface Deferred<T> {
    readonly promise: Promise<T>;
    readonly resolve: (value: T) => void;
    readonly reject: (cause: unknown) => void;
}

/** A promise the test settles by hand, to look at the state while a request is in flight. */
export function deferred<T = void>(): Deferred<T> {
    let resolve: (value: T) => void = noop;
    let reject: (cause: unknown) => void = noop;
    const promise = new Promise<T>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
    });

    return { promise, resolve, reject };
}
