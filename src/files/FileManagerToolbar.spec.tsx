import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme, type FileManagerModel } from '@pterodactyl/sdk/theme';
import { filesViews } from './index';
import { ENTRIES, deferred, listing, makeActions, managerModel, resolved } from './testSupport';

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
});

function renderToolbar(overrides: Partial<FileManagerModel> = {}): void {
    rendered = renderView('server.files.manager.toolbar', {
        themes,
        model: managerModel({ entries: ENTRIES, ...overrides }),
    });
}

function renderManager(overrides: Partial<FileManagerModel> = {}): void {
    rendered = renderView('server.files.manager', { themes, model: managerModel({ entries: ENTRIES, ...overrides }) });
}

const tab = (name: string) => screen.getByRole('tab', { name });
const selectAll = () => screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select all files' });

describe('view tabs', () => {
    test('arrows, Home and End move the selection and the focus, wrapping around', () => {
        renderToolbar();

        for (const [from, key, to] of [
            ['List', 'ArrowRight', 'Grid'],
            ['Grid', 'ArrowRight', 'List'],
            ['List', 'ArrowLeft', 'Grid'],
            ['Grid', 'ArrowLeft', 'List'],
            ['List', 'End', 'Grid'],
            ['Grid', 'Home', 'List'],
        ] as const) {
            // fireEvent answers false when the handler took the key over from the browser.
            expect(fireEvent.keyDown(tab(from), { key }), `${key} on ${from}`).toBe(false);
            expect(document.activeElement, `${key} on ${from}`).toBe(tab(to));
            expect(tab(to).getAttribute('aria-selected')).toBe('true');
            expect([tab(to).tabIndex, tab(from).tabIndex]).toEqual([0, -1]);
        }
    });

    test('leaves every other key to the browser', () => {
        renderToolbar();

        expect(fireEvent.keyDown(tab('List'), { key: 'Tab' })).toBe(true);
        expect(tab('List').getAttribute('aria-selected')).toBe('true');
    });
});

describe('breadcrumbs and select all', () => {
    test('links the parent folders and marks the current one', () => {
        const { newFileDestination } = managerModel();
        renderToolbar({
            breadcrumbs: [
                { name: 'container', path: '/', destination: newFileDestination },
                { name: 'config', path: '/config', destination: null },
            ],
        });
        const path = within(screen.getByRole('navigation', { name: 'Current folder' }));

        expect(path.getAllByRole('link').map((link) => link.textContent)).toEqual(['container']);
        expect(path.getByText('config').getAttribute('aria-current')).toBe('page');
    });

    test.each([
        ['nothing', [], false, false],
        ['some entries', ['alpha.txt'], false, true],
        ['every entry', ['plugins', 'alpha.txt', 'beta.txt'], true, false],
    ])('reflects a selection of %s', (_case, selection, checked, indeterminate) => {
        renderToolbar({ selection });

        expect(selectAll()).toMatchObject({ checked, indeterminate });
    });

    test('selects every entry in the order shown, and clears a full selection', () => {
        const select = vi.fn();
        renderToolbar({ actions: makeActions({ select }) });
        fireEvent.click(selectAll());
        expect(select).toHaveBeenLastCalledWith(['plugins', 'alpha.txt', 'beta.txt']);

        renderToolbar({ selection: ['plugins', 'alpha.txt', 'beta.txt'], actions: makeActions({ select }) });
        fireEvent.click(selectAll());
        expect(select).toHaveBeenLastCalledWith([]);
    });

    test('is empty and unchecked in an empty folder', () => {
        renderToolbar({ entries: [] });

        expect(selectAll()).toMatchObject({ checked: false, indeterminate: false });
    });

    test('a search counts only the entries it shows, not a hidden selection of the same size', () => {
        const select = vi.fn();
        renderToolbar({ selection: ['alpha.txt'], actions: makeActions({ select }) });
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'beta' } });

        expect(selectAll()).toMatchObject({ checked: false, indeterminate: false });
        fireEvent.click(selectAll());
        expect(select).toHaveBeenCalledExactlyOnceWith(['beta.txt']);
    });
});

describe('refresh', () => {
    test('asks the panel for the listing again and survives a refusal', async () => {
        const refresh = vi.fn().mockRejectedValue(new Error('offline'));
        renderToolbar({ actions: makeActions({ refresh }) });

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Refresh the file list' })));

        expect(refresh).toHaveBeenCalledOnce();
        expect(tab('List')).not.toBeNull();
    });

    test('is disabled while the listing refreshes', () => {
        renderToolbar({ refreshing: true });

        expect(screen.getByRole('button', { name: 'Refresh the file list' })).toHaveProperty('disabled', true);
    });
});

describe('uploading', () => {
    const picker = () => screen.getByLabelText<HTMLInputElement>('Upload files');

    test('the Upload button opens the file picker', () => {
        renderToolbar();
        const open = vi.fn();
        picker().addEventListener('click', open);

        fireEvent.click(screen.getByRole('button', { name: 'Upload' }));

        expect(open).toHaveBeenCalledOnce();
        expect(picker().multiple).toBe(true);
    });

    test('uploads the picked files, and nothing when the picker is cancelled', async () => {
        const upload = vi.fn().mockRejectedValue(new Error('Too large'));
        renderToolbar({ actions: makeActions({ upload }) });
        const files = [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')];

        fireEvent.change(picker(), { target: { files: [] } });
        fireEvent.change(picker(), { target: { files: null } });
        expect(upload).not.toHaveBeenCalled();

        await act(async () => fireEvent.change(picker(), { target: { files } }));
        expect(upload).toHaveBeenCalledExactlyOnceWith(files);
    });

    test('lists the uploads with their progress and cancels one or all', () => {
        const cancelUpload = vi.fn();
        const clearUploads = vi.fn();
        renderToolbar({
            uploads: [
                { id: 'u1', name: 'world.zip', loaded: 999, total: 1000 },
                { id: 'u2', name: 'empty.txt', loaded: 0, total: 0 },
                { id: 'u3', name: 'done.jar', loaded: 12, total: 10 },
            ],
            actions: makeActions({ cancelUpload, clearUploads }),
        });
        const uploads = within(screen.getByRole('region', { name: 'Uploads in progress' }));

        expect(uploads.getAllByRole('progressbar').map((bar) => bar.getAttribute('aria-valuenow'))).toEqual([
            '99',
            '0',
            '100',
        ]);
        fireEvent.click(uploads.getByRole('button', { name: 'Cancel upload of empty.txt' }));
        expect(cancelUpload).toHaveBeenCalledExactlyOnceWith('u2');
        fireEvent.click(uploads.getByRole('button', { name: 'Cancel all uploads' }));
        expect(clearUploads).toHaveBeenCalledOnce();
    });

    test('needs both create and update, while New needs only create', () => {
        renderToolbar({ permissions: { create: true, update: false, delete: true, archive: true } });

        expect(screen.queryByRole('button', { name: 'Upload' })).toBeNull();
        expect(screen.getByRole('button', { name: 'New' })).not.toBeNull();
        // The trash needs update and delete as well.
        expect(screen.queryByRole('button', { name: 'Trash' })).toBeNull();
    });
});

describe('search and the New menu on a standalone toolbar', () => {
    test('clears the search from its own button', () => {
        renderToolbar();
        const search = screen.getByRole('searchbox');
        expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
        fireEvent.change(search, { target: { value: 'beta' } });

        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

        expect(search).toHaveProperty('value', '');
    });

    test('offers a new file as a link and opens the folder dialog', async () => {
        renderToolbar();
        fireEvent.click(screen.getByRole('button', { name: 'New' }));

        expect((await screen.findByRole('menuitem', { name: 'New file' })).getAttribute('href')).toContain(
            '/files/new'
        );
        fireEvent.click(screen.getByRole('menuitem', { name: 'New folder' }));

        expect(within(await screen.findByRole('dialog')).getByText('Create folder')).not.toBeNull();
    });
});

describe('the toolbar in the trash', () => {
    async function openTrash(...names: string[]): Promise<void> {
        requests.getJson.mockResolvedValueOnce(listing(...names));
        fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
        await screen.findByRole('button', { name: 'Back to files' });
        if (names.length > 0) await screen.findByRole('checkbox', { name: `Select ${names[0]}` });
    }

    test('replaces the folder controls and selects or clears every trashed item', async () => {
        renderManager();
        await openTrash('a.log', 'b.log');
        const row = (name: string) => screen.getByRole('checkbox', { name: `Select ${name}` });

        expect(screen.queryByRole('tablist')).toBeNull();
        expect(screen.queryByRole('button', { name: 'New' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Upload' })).toBeNull();
        expect(selectAll()).toMatchObject({ checked: false, indeterminate: false });

        fireEvent.click(row('a.log'));
        expect(selectAll()).toMatchObject({ checked: false, indeterminate: true });
        fireEvent.click(selectAll());
        expect(row('a.log')).toHaveProperty('checked', true);
        expect(row('b.log')).toHaveProperty('checked', true);
        expect(selectAll()).toMatchObject({ checked: true, indeterminate: false });
        fireEvent.click(selectAll());
        expect(row('a.log')).toHaveProperty('checked', false);
        expect(row('b.log')).toHaveProperty('checked', false);
    });

    test('a search in the trash counts only the items it shows', async () => {
        renderManager();
        await openTrash('a.log', 'b.log');
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select a.log' }));

        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'b.log' } });

        expect(selectAll()).toMatchObject({ checked: false, indeterminate: false });
    });

    test('refresh reloads the trash, locked while it loads', async () => {
        const refresh = vi.fn(resolved);
        renderManager({ actions: makeActions({ refresh }) });
        await openTrash('a.log');
        const second = deferred<ReturnType<typeof listing>>();
        requests.getJson.mockReturnValueOnce(second.promise);
        const button = screen.getByRole('button', { name: 'Refresh the file list' });

        fireEvent.click(button);
        expect(button).toHaveProperty('disabled', true);
        await act(async () => second.resolve(listing('fresh.log')));

        expect(button).toHaveProperty('disabled', false);
        expect(screen.getByText('fresh.log')).not.toBeNull();
        expect(screen.queryByText('a.log')).toBeNull();
        expect(refresh).not.toHaveBeenCalled();
    });

    test('going back refreshes the folder and forgets the search', async () => {
        const refresh = vi.fn().mockRejectedValue(new Error('offline'));
        renderManager({ actions: makeActions({ refresh }) });
        await openTrash('a.log');
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'a.log' } });

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Back to files' })));

        expect(refresh).toHaveBeenCalledOnce();
        expect(screen.getByRole('searchbox')).toHaveProperty('value', '');
        expect(screen.getByRole('link', { name: /^alpha\.txt/ })).not.toBeNull();
    });
});
