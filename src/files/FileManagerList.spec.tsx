import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { toast } from '@pterodactyl/sdk';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme, type FileManagerModel } from '@pterodactyl/sdk/theme';
import { setProviderConfig } from '../core/configStore';
import { filesViews } from './index';
import {
    DELETE_URL,
    ENTRIES,
    deferred,
    entry,
    httpFailure,
    listing,
    makeActions,
    managerModel,
    resolved,
} from './testSupport';

vi.mock('../i18n', async () => {
    const { useTestT, intlLocale } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group), intlLocale };
});

const requests = vi.hoisted(() => ({ getJson: vi.fn(), sendWithoutBody: vi.fn() }));

vi.mock('../core/api/request', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../core/api/request')>()),
    ...requests,
}));

const themes = [defineTheme({ views: filesViews })];
let rendered: RenderedView | undefined;

beforeAll(async () => {
    await preloadTheme(themes);
});

beforeEach(() => {
    requests.getJson.mockReset();
    requests.sendWithoutBody.mockReset();
    requests.sendWithoutBody.mockResolvedValue(undefined);
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    setProviderConfig({});
    vi.restoreAllMocks();
});

function renderManager(overrides: Partial<FileManagerModel> = {}): void {
    rendered = renderView('server.files.manager', { themes, model: managerModel({ entries: ENTRIES, ...overrides }) });
}

function renderList(overrides: Partial<FileManagerModel> = {}): void {
    rendered = renderView('server.files.manager.list', {
        themes,
        model: managerModel({ entries: ENTRIES, ...overrides }),
    });
}

async function openMenu(name: string): Promise<string[]> {
    fireEvent.click(screen.getByRole('button', { name: `Actions for ${name}` }));

    return (await screen.findAllByRole('menuitem')).map((item) => item.textContent ?? '');
}

const choose = (item: string) => act(async () => fireEvent.click(screen.getByRole('menuitem', { name: item })));

describe('entries', () => {
    test('a row link is named by everything it shows: name, size and date', () => {
        renderList();
        const row = screen.getByRole('link', { name: /^beta\.txt.*300 Bytes.*2026/ });

        expect(row.getAttribute('href')).toContain('beta.txt');
        expect(row.hasAttribute('aria-label')).toBe(false);
        expect(screen.getByRole('link', { name: /^plugins.*—.*(2025|2026)/ })).not.toBeNull();
    });

    test('a card link is named by everything it shows too', () => {
        renderManager();
        fireEvent.click(screen.getByRole('tab', { name: 'Grid' }));
        const card = screen.getByRole('link', { name: /300 Bytes.*beta\.txt.*2026/ });

        expect(card.hasAttribute('aria-label')).toBe(false);
    });

    test('an entry that cannot be opened is shown without a link, as a row and as a card', () => {
        renderManager({ entries: [entry({ name: 'core.bin', destination: null })] });
        const panel = within(screen.getByRole('tabpanel'));

        expect(panel.getByText('core.bin')).not.toBeNull();
        expect(panel.queryByRole('link')).toBeNull();
        fireEvent.click(screen.getByRole('tab', { name: 'Grid' }));
        expect(within(screen.getByRole('tabpanel')).getByText('core.bin')).not.toBeNull();
        expect(within(screen.getByRole('tabpanel')).queryByRole('link')).toBeNull();
    });

    test('unticking a row keeps the rest of the selection', () => {
        const select = vi.fn();
        renderList({ selection: ['alpha.txt', 'beta.txt'], actions: makeActions({ select }) });

        fireEvent.click(screen.getByRole('checkbox', { name: 'Select alpha.txt' }));

        expect(select).toHaveBeenCalledExactlyOnceWith(['beta.txt']);
    });

    test('sorts by name from the active column header', () => {
        renderList();
        fireEvent.click(screen.getByRole('button', { name: 'Sort by Name, sorted ascending' }));

        expect(screen.getByRole('button', { name: 'Sort by Name, sorted descending' })).not.toBeNull();
        expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
            expect.stringMatching(/^plugins/),
            expect.stringMatching(/^beta/),
            expect.stringMatching(/^alpha/),
        ]);
    });
});

describe('folder states', () => {
    test('announces the first load instead of an empty folder', () => {
        renderList({ loading: true, entries: [] });

        expect(screen.getByRole('status', { name: 'Loading files...' }).getAttribute('aria-busy')).toBe('true');
        expect(screen.queryByText('This folder is empty')).toBeNull();
    });

    test('an empty folder suggests creating only to those who can', () => {
        renderList({ entries: [] });
        expect(screen.getByText('Upload files or create a new file or folder to get started.')).not.toBeNull();

        renderList({ entries: [], permissions: { create: false, update: true, delete: true, archive: true } });
        expect(screen.getByText('There are no files in this folder.')).not.toBeNull();
    });

    test('warns when the panel lists only part of the folder', () => {
        const notice = 'This folder is too large to show in full; only the first 250 items are listed.';
        renderList();
        expect(screen.queryByText(notice)).toBeNull();

        renderList({ truncated: true });
        expect(screen.getByRole('status').textContent).toBe(notice);
    });
});

describe('row menu', () => {
    test('offers what fits each kind of entry', async () => {
        renderList({ entries: [entry({ name: 'plugins', kind: 'directory', extractable: false })] });
        expect(await openMenu('plugins')).toEqual(['Rename', 'Move', 'Permissions', 'Archive', 'Move to trash']);

        renderList({ entries: [entry({ name: 'world.zip', kind: 'archive', extractable: true })] });
        expect(await openMenu('world.zip')).toEqual([
            'Rename',
            'Move',
            'Permissions',
            'Copy',
            'Download',
            'Extract',
            'Move to trash',
        ]);
    });

    test('extracting needs to create and update', async () => {
        renderList({
            entries: [entry({ name: 'world.zip', kind: 'archive', extractable: true })],
            permissions: { create: true, update: false, delete: false, archive: true },
        });

        expect(await openMenu('world.zip')).toEqual(['Copy', 'Download']);
    });

    test.each([
        ['Copy', 'copy', 'alpha.txt', 'alpha.txt'],
        ['Download', 'download', 'alpha.txt', 'alpha.txt'],
        ['Archive', 'archive', 'alpha.txt', ['alpha.txt']],
        ['Extract', 'extract', 'world.zip', 'world.zip'],
    ] as const)('%s runs the panel action on the entry', async (item, action, name, argument) => {
        const run = vi.fn(resolved);
        renderList({
            entries: [...ENTRIES, entry({ name: 'world.zip', kind: 'archive', extractable: true })],
            actions: makeActions({ [action]: run }),
        });
        await openMenu(name);

        await choose(item);

        expect(run).toHaveBeenCalledExactlyOnceWith(argument);
    });

    test('a failed copy is left to the panel toast; a failed download is explained here', async () => {
        const error = vi.spyOn(toast, 'error').mockImplementation(() => '');
        const copy = vi.fn().mockRejectedValue(httpFailure(500));
        const download = vi.fn().mockRejectedValueOnce(httpFailure(500)).mockRejectedValueOnce(httpFailure(403));
        renderList({ actions: makeActions({ copy, download }) });

        await openMenu('alpha.txt');
        await choose('Copy');
        expect(copy).toHaveBeenCalledOnce();
        expect(error).not.toHaveBeenCalled();

        await openMenu('alpha.txt');
        await choose('Download');
        expect(error).toHaveBeenLastCalledWith('The download could not be started.');
        await openMenu('alpha.txt');
        await choose('Download');
        expect(error).toHaveBeenLastCalledWith('Your account does not have permission to do that.');
    });

    test('Delete asks for the typed name when the trash is off', async () => {
        setProviderConfig({ trash_enabled: false });
        renderList();
        await openMenu('alpha.txt');

        await choose('Delete');

        const dialog = within(await screen.findByRole('dialog'));
        expect(dialog.getByText('alpha.txt will be deleted permanently. This cannot be undone.')).not.toBeNull();
    });
});

describe('trash panel', () => {
    async function openTrash(...names: string[]): Promise<void> {
        requests.getJson.mockResolvedValueOnce(listing(...names));
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Trash' })));
    }

    test('announces the first load and blocks emptying until something is there', async () => {
        renderManager();
        const load = deferred<ReturnType<typeof listing>>();
        requests.getJson.mockReturnValueOnce(load.promise);
        fireEvent.click(screen.getByRole('button', { name: 'Trash' }));

        expect(screen.getByRole('status', { name: 'Loading files...' })).not.toBeNull();
        const empty = screen.getByRole('button', { name: 'Empty the trash' });
        expect(empty).toHaveProperty('disabled', true);

        await act(async () => load.resolve(listing('a.log')));
        expect(screen.queryByRole('status')).toBeNull();
        expect(empty).toHaveProperty('disabled', false);
    });

    test.each([
        [48, 'Items in the trash are deleted permanently after 2 days.'],
        [36, 'Items in the trash are deleted permanently after 36 hours.'],
        [12, 'Items in the trash are deleted permanently after 12 hours.'],
    ])('states a retention of %i hours', async (hours, text) => {
        setProviderConfig({ trash_auto_delete_hours: hours });
        renderManager();
        await openTrash();

        expect(screen.getByText(text)).not.toBeNull();
    });

    test('a search without matches can be cleared from the message', async () => {
        renderManager();
        await openTrash('a.log');
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: ' zzz ' } });

        const message = screen.getByText('No files or folders match "zzz".').parentElement;
        if (message === null) throw new Error('The message has no container');
        fireEvent.click(within(message).getByRole('button', { name: 'Clear search' }));

        expect(screen.getByText('a.log')).not.toBeNull();
    });

    test('retries a failed load', async () => {
        renderManager();
        requests.getJson.mockRejectedValueOnce(httpFailure(500));
        fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
        expect((await screen.findByRole('alert')).textContent).toBe('The trash could not be loaded.');

        requests.getJson.mockResolvedValueOnce(listing('a.log'));
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })));

        expect(screen.queryByRole('alert')).toBeNull();
        expect(screen.getByText('a.log')).not.toBeNull();
    });

    test('deletes one item from its menu after typing its name', async () => {
        const success = vi.spyOn(toast, 'success').mockImplementation(() => '');
        renderManager();
        await openTrash('a.log', 'b.log');
        expect(await openMenu('a.log')).toEqual(['Delete permanently']);
        await choose('Delete permanently');
        const dialog = within(await screen.findByRole('dialog'));

        fireEvent.change(dialog.getByRole('textbox'), { target: { value: 'a.log' } });
        requests.getJson.mockResolvedValueOnce(listing('b.log'));
        await act(async () => fireEvent.click(dialog.getByRole('button', { name: 'Delete permanently' })));

        expect(requests.sendWithoutBody).toHaveBeenCalledExactlyOnceWith('post', DELETE_URL, {
            root: '/plasma_trash',
            files: ['a.log'],
        });
        expect(success).toHaveBeenCalledExactlyOnceWith('Deleted permanently.');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.queryByText('a.log')).toBeNull();
        expect(screen.getByText('b.log')).not.toBeNull();
    });
});
