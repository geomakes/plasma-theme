import { act, cleanup, renderHook, screen, type RenderHookResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { toast } from '@pterodactyl/sdk';
import type { FileManagerModel } from '@pterodactyl/sdk/theme';
import { setProviderConfig } from '../core/configStore';
import { FileBrowserProvider, useFileBrowser, type FileBrowserValue } from './FileBrowserContext';
import {
    DELETE_URL,
    ENTRIES,
    TRASH_URL,
    deferred,
    httpFailure,
    listing,
    makeActions,
    managerModel,
    resolved,
} from './testSupport';

vi.mock('../i18n', async () => {
    const { useTestT, intlLocale } = await import('./testI18n');
    const { t, ...translation } = useTestT('files');
    return { useT: () => ({ ...translation, t }), intlLocale };
});

const requests = vi.hoisted(() => ({ getJson: vi.fn(), sendWithoutBody: vi.fn() }));

vi.mock('../core/api/request', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../core/api/request')>()),
    ...requests,
}));

const success = vi.spyOn(toast, 'success');

beforeEach(() => {
    requests.getJson.mockReset();
    requests.sendWithoutBody.mockReset();
    requests.sendWithoutBody.mockResolvedValue(undefined);
    success.mockReset();
});

afterEach(() => {
    cleanup();
    setProviderConfig({});
});

type Browser = RenderHookResult<FileBrowserValue, unknown>['result'];

/** Mounts the provider as a theme view would and returns the browser its children read. */
function mountBrowser(overrides: Partial<FileManagerModel> = {}): {
    readonly browser: Browser;
    readonly update: (next: Partial<FileManagerModel>) => void;
} {
    const base = managerModel({ entries: ENTRIES, ...overrides });
    let model = base;
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
        <FileBrowserProvider model={model}>{children}</FileBrowserProvider>
    );
    const { result, rerender } = renderHook(
        () => {
            const browser = useFileBrowser();
            if (browser === null) throw new Error('No provider');
            return browser;
        },
        { wrapper }
    );

    return {
        browser: result,
        update: (next) => {
            model = { ...base, ...next };
            rerender();
        },
    };
}

test('there is no browser outside a provider', () => {
    expect(renderHook(() => useFileBrowser()).result.current).toBeNull();
});

describe('opening dialogs', () => {
    test.each(['requestMove', 'requestChmod', 'requestDelete', 'requestTrashDelete'] as const)(
        '%s ignores an empty selection',
        (request) => {
            const { browser } = mountBrowser();

            act(() => browser.current[request]([]));

            expect(browser.current.dialog).toBeNull();
            expect(screen.queryByRole('dialog')).toBeNull();
        }
    );

    test('an empty trash cannot be emptied', () => {
        const { browser } = mountBrowser();

        act(() => browser.current.requestEmptyTrash());

        expect(browser.current.dialog).toBeNull();
    });
});

describe('navigation', () => {
    test('entering another folder forgets the search but a refresh keeps it', () => {
        const { browser, update } = mountBrowser({ directory: '/' });
        act(() => browser.current.setQuery('beta'));
        expect(browser.current.entries.map(({ name }) => name)).toEqual(['beta.txt']);

        update({ directory: '/', refreshing: true });
        expect(browser.current.query).toBe('beta');

        update({ directory: '/plugins' });
        expect(browser.current.query).toBe('');
        expect(browser.current.entries).toHaveLength(3);
    });
});

describe('loading the trash', () => {
    test('stays closed for a user who may not delete', () => {
        const { browser } = mountBrowser({
            permissions: { create: true, update: true, delete: false, archive: true },
        });

        act(() => browser.current.openTrash());

        expect(browser.current.trash.open).toBe(false);
        expect(requests.getJson).not.toHaveBeenCalled();
    });

    test('an answer that arrives after leaving the trash is dropped, success or failure', async () => {
        const { browser } = mountBrowser();
        const slow = deferred<unknown>();
        const failing = deferred<unknown>();

        for (const [load, settle] of [
            [slow, () => slow.resolve(listing('late.log'))],
            [failing, () => failing.reject(httpFailure(500))],
        ] as const) {
            requests.getJson.mockReturnValueOnce(load.promise);
            act(() => browser.current.openTrash());
            act(() => browser.current.closeTrash());
            await act(async () => settle());
        }

        expect(browser.current.trash).toMatchObject({ open: false, all: [], error: null });
    });

    test('only the newest of two reloads counts', async () => {
        const { browser } = mountBrowser();
        const old = deferred<unknown>();
        const fresh = deferred<unknown>();
        requests.getJson.mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
        act(() => browser.current.openTrash());
        act(() => browser.current.reloadTrash());

        await act(async () => fresh.resolve(listing('fresh.log')));
        await act(async () => old.resolve(listing('old.log')));

        expect(browser.current.trashEntries.map(({ name }) => name)).toEqual(['fresh.log']);
        expect(browser.current.trash.loading).toBe(false);
    });

    test('a reload drops the selected items that are gone and duplicates never count twice', async () => {
        const { browser } = mountBrowser();
        requests.getJson.mockResolvedValueOnce(listing('a.log', 'b.log'));
        await act(async () => browser.current.openTrash());
        act(() => browser.current.setTrashSelection(['a.log', 'b.log', 'a.log']));
        expect(browser.current.trash.selection).toEqual(['a.log', 'b.log']);

        requests.getJson.mockResolvedValueOnce(listing('b.log'));
        await act(async () => browser.current.reloadTrash());

        expect(browser.current.trash.selection).toEqual(['b.log']);
    });
});

describe('successful changes', () => {
    test.each([
        ['createDirectory', ['x'], (b: FileBrowserValue) => b.createFolder('x')],
        ['rename', [[{ from: 'a', to: 'b' }]], (b: FileBrowserValue) => b.renameEntry('a', 'b')],
        ['move', [['a'], 'b'], (b: FileBrowserValue) => b.moveEntries(['a'], 'b')],
        [
            'chmod',
            [[{ file: 'a', mode: '644' }]],
            (b: FileBrowserValue) => b.chmodEntries([{ file: 'a', mode: '644' }]),
        ],
        ['remove', [['a']], (b: FileBrowserValue) => b.deleteNames(['a'])],
    ] as const)('%s runs the panel action, closes the dialog and leaves the toast to the panel', async (...row) => {
        const [action, sent, submit] = row;
        const run = vi.fn(resolved);
        const { browser } = mountBrowser({ actions: makeActions({ [action]: run }) });
        act(() => browser.current.requestNewFolder());
        expect(screen.getByRole('dialog')).not.toBeNull();

        await act(() => submit(browser.current));

        expect(run).toHaveBeenCalledExactlyOnceWith(...sent);
        expect(browser.current.dialog).toBeNull();
        expect(success).not.toHaveBeenCalled();
    });
});

describe('failed changes', () => {
    const DENIED = 'Your account does not have permission to do that.';

    test.each([
        ['createDirectory', 'The folder could not be created.', (b: FileBrowserValue) => b.createFolder('x')],
        ['rename', 'The item could not be renamed.', (b: FileBrowserValue) => b.renameEntry('a', 'b')],
        ['move', 'The item could not be moved.', (b: FileBrowserValue) => b.moveEntries(['a'], 'b')],
        [
            'chmod',
            'The permissions could not be updated.',
            (b: FileBrowserValue) => b.chmodEntries([{ file: 'a', mode: '644' }]),
        ],
        ['remove', 'The item could not be deleted.', (b: FileBrowserValue) => b.deleteNames(['a'])],
    ] as const)('%s keeps the dialog and rejects with a readable reason', async (action, fallback, submit) => {
        const run = vi.fn().mockRejectedValueOnce(httpFailure(500)).mockRejectedValueOnce(httpFailure(403));
        const { browser } = mountBrowser({ actions: makeActions({ [action]: run }) });
        act(() => browser.current.requestNewFolder());

        await expect(submit(browser.current)).rejects.toThrow(fallback);
        await expect(submit(browser.current)).rejects.toThrow(DENIED);

        expect(browser.current.dialog).toEqual({ kind: 'new-folder' });
    });

    test('a failed move to the trash keeps the selection and announces nothing', async () => {
        const select = vi.fn();
        requests.sendWithoutBody.mockRejectedValueOnce(httpFailure(500));
        const { browser } = mountBrowser({ directory: '/config', actions: makeActions({ select }) });
        act(() => browser.current.requestDelete(['a.txt']));

        await expect(browser.current.trashNames(['a.txt'])).rejects.toThrow(
            'The item could not be moved to the trash.'
        );

        expect(requests.sendWithoutBody).toHaveBeenCalledExactlyOnceWith('post', TRASH_URL, {
            directory: '/config',
            files: ['a.txt'],
        });
        expect(browser.current.dialog).toEqual({ kind: 'trash', names: ['a.txt'] });
        expect(select).not.toHaveBeenCalled();
        expect(success).not.toHaveBeenCalled();
    });

    test('a refresh that fails after moving to the trash does not undo the success', async () => {
        const refresh = vi.fn().mockRejectedValue(httpFailure(500));
        const { browser } = mountBrowser({ actions: makeActions({ refresh }) });

        await act(() => browser.current.trashNames(['a.txt']));

        expect(refresh).toHaveBeenCalledOnce();
        expect(success).toHaveBeenCalledExactlyOnceWith('Moved to the trash.');
    });

    test.each([
        [false, 'The item could not be deleted.'],
        [true, 'The trash could not be emptied.'],
    ])('a failed permanent deletion (emptying: %s) releases the trash', async (empty, message) => {
        requests.sendWithoutBody.mockRejectedValueOnce(httpFailure(500));
        const { browser } = mountBrowser();

        await act(() => expect(browser.current.deleteTrashNames(['a.log'], empty)).rejects.toThrow(message));

        expect(requests.sendWithoutBody.mock.calls[0]?.[1]).toBe(DELETE_URL);
        expect(browser.current.trash.busy).toBe(false);
        expect(success).not.toHaveBeenCalled();
        expect(requests.getJson).not.toHaveBeenCalled();
    });
});

describe('restoring', () => {
    test('sends nothing for an empty selection', async () => {
        const refresh = vi.fn(resolved);
        const { browser } = mountBrowser({ actions: makeActions({ refresh }) });

        await act(() => browser.current.restore([]));

        expect(requests.sendWithoutBody).not.toHaveBeenCalled();
        expect(refresh).not.toHaveBeenCalled();
    });
});
