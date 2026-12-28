import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { toast } from '@pterodactyl/sdk';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme, type FileManagerModel } from '@pterodactyl/sdk/theme';
import { filesViews } from './index';
import { ENTRIES, TRASH_URL, deferred, httpFailure, listing, makeActions, managerModel, resolved } from './testSupport';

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
    vi.restoreAllMocks();
});

function renderSelection(overrides: Partial<FileManagerModel> = {}): void {
    rendered = renderView('server.files.manager.selection', {
        themes,
        model: managerModel({ entries: ENTRIES, selection: ['alpha.txt', 'beta.txt'], ...overrides }),
    });
}

const bar = () => within(screen.getByRole('toolbar', { name: 'Selection actions' }));
const buttonNames = () =>
    bar()
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label') ?? button.textContent);

describe('selection in a folder', () => {
    test('appears only with something selected and counts it', () => {
        renderSelection({ selection: [] });
        expect(screen.queryByRole('toolbar')).toBeNull();

        renderSelection();
        expect(bar().getByText('Selected: 2')).not.toBeNull();
    });

    test('offers only what the user may do', () => {
        renderSelection();
        expect(buttonNames()).toEqual(['Move', 'Permissions', 'Archive', 'Move to trash', 'Clear selection']);

        renderSelection({ permissions: { create: false, update: false, delete: false, archive: false } });
        expect(buttonNames()).toEqual(['Clear selection']);
    });

    test('archives and clears the selection, ignoring a failure the panel already reported', async () => {
        const archive = vi.fn().mockRejectedValue(httpFailure(500));
        const select = vi.fn();
        renderSelection({ actions: makeActions({ archive, select }) });

        await act(async () => fireEvent.click(bar().getByRole('button', { name: 'Archive' })));
        expect(archive).toHaveBeenCalledExactlyOnceWith(['alpha.txt', 'beta.txt']);

        fireEvent.click(bar().getByRole('button', { name: 'Clear selection' }));
        expect(select).toHaveBeenCalledExactlyOnceWith([]);
    });
});

describe('selection in the trash', () => {
    async function selectInTrash(refresh = vi.fn(resolved)): Promise<void> {
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({ entries: ENTRIES, actions: makeActions({ refresh }) }),
        });
        requests.getJson.mockResolvedValueOnce(listing('a.log', 'b.log', 'c.log'));
        fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
        fireEvent.click(await screen.findByRole('checkbox', { name: 'Select a.log' }));
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select b.log' }));
    }

    test('restores the selected items, locked while it runs, and refreshes the folder', async () => {
        const success = vi.spyOn(toast, 'success').mockImplementation(() => '');
        const refresh = vi.fn(resolved);
        await selectInTrash(refresh);
        const restore = deferred();
        requests.sendWithoutBody.mockReturnValueOnce(restore.promise);
        requests.getJson.mockResolvedValueOnce(listing('c.log'));

        fireEvent.click(bar().getByRole('button', { name: 'Restore selected' }));
        expect(requests.sendWithoutBody).toHaveBeenCalledExactlyOnceWith('post', `${TRASH_URL}/restore`, {
            files: ['a.log', 'b.log'],
        });
        for (const name of ['Restore selected', 'Delete permanently']) {
            expect(bar().getByRole('button', { name })).toHaveProperty('disabled', true);
        }
        expect(screen.getByRole('checkbox', { name: 'Select c.log' })).toHaveProperty('disabled', true);

        await act(async () => restore.resolve());
        expect(screen.queryByRole('toolbar')).toBeNull();
        expect(screen.queryByText('a.log')).toBeNull();
        expect(screen.getByRole('checkbox', { name: 'Select c.log' })).toHaveProperty('disabled', false);
        expect(success).toHaveBeenCalledExactlyOnceWith('Restored from the trash.');
        expect(refresh).toHaveBeenCalledOnce();
    });

    test('keeps the selection and explains a failed restore', async () => {
        const error = vi.spyOn(toast, 'error').mockImplementation(() => '');
        await selectInTrash();
        requests.sendWithoutBody.mockRejectedValueOnce(httpFailure(500));

        await act(async () => fireEvent.click(bar().getByRole('button', { name: 'Restore selected' })));

        expect(error).toHaveBeenCalledExactlyOnceWith('The item could not be restored.');
        expect(bar().getByText('Selected: 2')).not.toBeNull();
        expect(bar().getByRole('button', { name: 'Restore selected' })).toHaveProperty('disabled', false);
        expect(requests.getJson).toHaveBeenCalledOnce();
    });

    test('deleting the selection asks for the DELETE token', async () => {
        await selectInTrash();

        fireEvent.click(bar().getByRole('button', { name: 'Delete permanently' }));

        const dialog = within(await screen.findByRole('dialog'));
        expect(dialog.getByLabelText('Type DELETE to confirm.')).not.toBeNull();
        expect(dialog.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['a.log', 'b.log']);
    });

    test('unticks one item and clears the rest', async () => {
        await selectInTrash();

        fireEvent.click(screen.getByRole('checkbox', { name: 'Select a.log' }));
        expect(bar().getByText('Selected: 1')).not.toBeNull();
        expect(screen.getByRole('checkbox', { name: 'Select b.log' })).toHaveProperty('checked', true);

        fireEvent.click(bar().getByRole('button', { name: 'Clear selection' }));
        expect(screen.queryByRole('toolbar')).toBeNull();
        expect(screen.getByRole('checkbox', { name: 'Select b.log' })).toHaveProperty('checked', false);
    });
});
