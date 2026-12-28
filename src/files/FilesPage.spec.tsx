import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createTestServer, preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme } from '@pterodactyl/sdk/theme';
import { setProviderConfig } from '../core/configStore';
import { filesViews } from './index';
import { resetTestLocale, setTestLocale } from './testI18n';
import { ENTRIES, SERVER_UUID, listing, makeActions, managerModel, resolved } from './testSupport';

vi.mock('../i18n', async () => {
    const { useTestT, intlLocale } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group), intlLocale };
});

const requests = vi.hoisted(() => ({
    getJson: vi.fn(),
    sendWithoutBody: vi.fn(),
}));

vi.mock('../core/api/request', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../core/api/request')>();
    return { ...actual, getJson: requests.getJson, sendWithoutBody: requests.sendWithoutBody };
});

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
    resetTestLocale();
    setProviderConfig({});
});

/** The entries linked inside the list/grid panel, in order (the toolbar breadcrumb is a link too). */
function linkNames(): string[] {
    const panel = screen.getByRole('tabpanel');
    return within(panel)
        .queryAllByRole('link')
        .map((link) => ENTRIES.find(({ name }) => link.textContent?.includes(name))?.name ?? '');
}

describe('page.server.files', () => {
    test('renders the Stitch header, the manager and both page slots', () => {
        rendered = renderView('page.server.files', {
            themes,
            slots: {
                'server.files.before': () => <span>files-before</span>,
                'server.files.after': () => <span>files-after</span>,
            },
        });

        expect(screen.getByRole('heading', { level: 1, name: 'Files' })).not.toBeNull();
        expect(screen.getByText("Browse, upload and edit your server's files.")).not.toBeNull();
        expect(screen.getByText('files-before')).not.toBeNull();
        expect(screen.getByText('files-after')).not.toBeNull();
        // The manager's default fixture lists a folder and a file.
        expect(screen.getByRole('link', { name: /^plugins/ })).not.toBeNull();
        expect(screen.getByRole('link', { name: /^config\.json/ })).not.toBeNull();
    });

    test('a failed listing replaces the manager with a localized error and a retry', () => {
        const retry = vi.fn();
        rendered = renderView('page.server.files', {
            themes,
            model: { loading: false, error: 'The directory does not exist.', retry },
        });

        expect(screen.getByRole('heading', { level: 2, name: 'The files could not be loaded' })).not.toBeNull();
        expect(screen.getByText('The directory does not exist.')).not.toBeNull();
        expect(screen.queryByRole('tablist')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledTimes(1);
    });

    test('draws the configured copyright footer in the normal and error states', () => {
        setProviderConfig({ copyright_text: 'Plasma © 2026' });
        rendered = renderView('page.server.files', { themes });
        expect(rendered.container.querySelector('footer')?.textContent).toBe('Plasma © 2026');

        rendered = renderView('page.server.files', {
            themes,
            model: { loading: false, error: 'The directory does not exist.', retry: vi.fn() },
        });
        expect(rendered.container.querySelector('footer')?.textContent).toBe('Plasma © 2026');
    });

    test('titles the document with the Files page title', () => {
        rendered = renderView('page.server.files', { themes });
        expect(document.title).toBe('Files');
    });
});

describe('server.files.manager', () => {
    test('keeps the toolbar and selection slots with the model data', () => {
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({ entries: ENTRIES, selection: ['alpha.txt'] }),
            slots: {
                'server.files.toolbar': ({ data }) => <span>toolbar-{data.directory}</span>,
                'server.files.selectionActions': () => <span>selection-slot</span>,
            },
        });

        expect(screen.getByText('toolbar-/')).not.toBeNull();
        expect(screen.getByText('selection-slot')).not.toBeNull();
        expect(screen.getByRole('toolbar', { name: 'Selection actions' })).not.toBeNull();
    });

    test('lists folders first and switches to the grid view', () => {
        rendered = renderView('server.files.manager', { themes, model: managerModel({ entries: ENTRIES }) });

        expect(linkNames()).toEqual(['plugins', 'alpha.txt', 'beta.txt']);
        expect(screen.getByRole('tab', { name: 'List' }).getAttribute('aria-selected')).toBe('true');

        fireEvent.click(screen.getByRole('tab', { name: 'Grid' }));
        expect(screen.getByRole('tab', { name: 'Grid' }).getAttribute('aria-selected')).toBe('true');
        expect(linkNames()).toEqual(['plugins', 'alpha.txt', 'beta.txt']);
        // The grid renders inside the single active tab panel.
        expect(screen.getByRole('tabpanel')).not.toBeNull();
    });

    test('search filters the listing, reports no matches and clears', () => {
        rendered = renderView('server.files.manager', { themes, model: managerModel({ entries: ENTRIES }) });
        const search = screen.getByRole('searchbox', { name: 'Search files and folders' });

        fireEvent.change(search, { target: { value: 'beta' } });
        expect(linkNames()).toEqual(['beta.txt']);

        fireEvent.change(search, { target: { value: 'missing' } });
        expect(linkNames()).toHaveLength(0);
        expect(screen.getByRole('heading', { name: 'No matches' })).not.toBeNull();

        // The toolbar's icon button and the empty state's text button both clear the query.
        const clearButtons = screen.getAllByRole('button', { name: 'Clear search' });
        expect(clearButtons).toHaveLength(2);
        fireEvent.click(clearButtons[clearButtons.length - 1] ?? clearButtons[0] ?? document.body);
        expect(linkNames()).toHaveLength(3);
    });

    test('sorts by size descending on first click and ascending on the second', () => {
        rendered = renderView('server.files.manager', { themes, model: managerModel({ entries: ENTRIES }) });

        fireEvent.click(screen.getByRole('button', { name: 'Sort by Size' }));
        expect(linkNames()).toEqual(['plugins', 'beta.txt', 'alpha.txt']);
        expect(screen.getByRole('button', { name: 'Sort by Size, sorted descending' })).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Sort by Size, sorted descending' }));
        expect(linkNames()).toEqual(['plugins', 'alpha.txt', 'beta.txt']);
    });

    test('shows the empty folder state and the upload progress of the model', () => {
        rendered = renderView('server.files.manager', { themes, model: managerModel({ entries: [] }) });
        expect(screen.getByRole('heading', { name: 'This folder is empty' })).not.toBeNull();

        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({
                entries: ENTRIES,
                uploads: [{ id: 'u1', name: 'world.zip', loaded: 24 * 1024 ** 2, total: 48 * 1024 ** 2 }],
            }),
        });
        expect(screen.getByRole('progressbar', { name: 'Uploading world.zip: 50%' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Cancel upload of world.zip' })).not.toBeNull();
    });

    test('read-only permissions hide upload and New but keep the row menus', () => {
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({
                entries: ENTRIES,
                permissions: { create: false, update: false, delete: false, archive: false },
            }),
        });

        expect(screen.queryByRole('button', { name: 'Upload' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'New' })).toBeNull();
        // Every row keeps its menu trigger; rows with no built-in action still open it for the slot.
        expect(screen.getByRole('button', { name: 'Actions for plugins' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Actions for alpha.txt' })).not.toBeNull();
        expect(screen.getByRole('link', { name: /^alpha\.txt/ })).not.toBeNull();
    });

    test('rename-only permissions keep Move and Permissions in the row menu while hiding create, upload and delete', async () => {
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({
                entries: ENTRIES,
                permissions: { create: false, update: true, delete: false, archive: false },
            }),
        });

        expect(screen.queryByRole('button', { name: 'Upload' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'New' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Actions for plugins' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Actions for alpha.txt' })).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Actions for alpha.txt' }));
        expect(await screen.findByRole('menuitem', { name: 'Rename' })).not.toBeNull();
        expect(screen.getByRole('menuitem', { name: 'Move' })).not.toBeNull();
        expect(screen.getByRole('menuitem', { name: 'Permissions' })).not.toBeNull();
        expect(screen.queryByRole('menuitem', { name: 'Delete' })).toBeNull();
    });

    test('renders the server.files.rowActions slot for a row without built-in actions, list and grid', async () => {
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({
                entries: ENTRIES,
                permissions: { create: false, update: false, delete: false, archive: false },
            }),
            slots: {
                'server.files.rowActions': ({ data }) => <span>row-actions-{data.file.attributes.name}</span>,
            },
        });

        fireEvent.click(screen.getByRole('button', { name: 'Actions for plugins' }));
        expect(await screen.findByText('row-actions-plugins')).not.toBeNull();
        fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

        fireEvent.click(screen.getByRole('tab', { name: 'Grid' }));
        fireEvent.click(screen.getByRole('button', { name: 'Actions for plugins' }));
        expect(await screen.findByText('row-actions-plugins')).not.toBeNull();
    });

    test('opens the row action menu on right-click over a row', async () => {
        rendered = renderView('server.files.manager', { themes, model: managerModel({ entries: ENTRIES }) });

        fireEvent.contextMenu(screen.getByRole('link', { name: /^beta\.txt/ }));

        expect(await screen.findByRole('menuitem', { name: 'Download' })).not.toBeNull();
        expect(screen.getByRole('menuitem', { name: 'Permissions' })).not.toBeNull();
    });
});

describe('trash flow', () => {
    test('moves selected files to the Plasma trash, lists them and restores them', async () => {
        const select = vi.fn();
        const refresh = vi.fn(resolved);
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({
                entries: ENTRIES,
                selection: ['alpha.txt'],
                actions: makeActions({ select, refresh }),
            }),
        });
        requests.getJson.mockResolvedValueOnce(listing('alpha.txt')).mockResolvedValueOnce(listing());

        // Ticking another row extends the selection the model already holds.
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select beta.txt' }));
        expect(select).toHaveBeenLastCalledWith(['alpha.txt', 'beta.txt']);

        fireEvent.click(screen.getByRole('button', { name: 'Move to trash' }));
        let dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Move to trash?')).not.toBeNull();
        expect(
            within(dialog).getByText('alpha.txt will be moved to the trash. You can restore it later.')
        ).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Move to trash' }));
        await waitFor(() => {
            expect(requests.sendWithoutBody).toHaveBeenCalledWith(
                'post',
                `/api/client/servers/${SERVER_UUID}/extensions/plasma-theme/trash`,
                { directory: '/', files: ['alpha.txt'] }
            );
        });
        await waitFor(() => expect(refresh).toHaveBeenCalled());
        expect(select).toHaveBeenLastCalledWith([]);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
        await waitFor(() => expect(screen.getByText('alpha.txt')).not.toBeNull());
        expect(requests.getJson).toHaveBeenCalledWith(
            `/api/client/servers/${SERVER_UUID}/files/list`,
            expect.anything(),
            { params: { directory: '/plasma_trash' } }
        );
        expect(screen.getByText('Items in the trash are deleted permanently after 7 days.')).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Restore alpha.txt' }));
        await waitFor(() => {
            expect(requests.sendWithoutBody).toHaveBeenCalledWith(
                'post',
                `/api/client/servers/${SERVER_UUID}/extensions/plasma-theme/trash/restore`,
                { files: ['alpha.txt'] }
            );
        });
        await waitFor(() => expect(screen.getByRole('heading', { name: 'The trash is empty' })).not.toBeNull());
    });

    test('empties the trash only after the typed confirmation', async () => {
        rendered = renderView('server.files.manager', { themes, model: managerModel({ entries: ENTRIES }) });
        requests.getJson.mockResolvedValueOnce(listing('alpha.txt'));

        fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
        await waitFor(() => expect(screen.getByText('alpha.txt')).not.toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'Empty the trash' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Empty the trash?')).not.toBeNull();
        expect(
            within(dialog).getByText('All 1 items in the trash will be deleted permanently. This cannot be undone.')
        ).not.toBeNull();

        expect(dialog.querySelector('label')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Type DELETE to confirm.');
        const confirm = within(dialog).getByRole('button', { name: 'Empty the trash' });
        expect(confirm).toHaveProperty('disabled', true);
        const input = within(dialog).getByLabelText(/to confirm/);
        fireEvent.change(input, { target: { value: 'delete' } });
        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.change(input, { target: { value: 'DELETE' } });
        expect(confirm).toHaveProperty('disabled', false);

        requests.getJson.mockResolvedValueOnce(listing());
        fireEvent.click(confirm);
        await waitFor(() => {
            expect(requests.sendWithoutBody).toHaveBeenCalledWith(
                'post',
                `/api/client/servers/${SERVER_UUID}/files/delete`,
                { root: '/plasma_trash', files: ['alpha.txt'] }
            );
        });
        await waitFor(() => expect(screen.getByRole('heading', { name: 'The trash is empty' })).not.toBeNull());
    });

    test('a missing trash folder lists as empty; a failed load offers a retry', async () => {
        rendered = renderView('server.files.manager', { themes, model: managerModel({ entries: ENTRIES }) });
        requests.getJson.mockRejectedValueOnce({ response: { status: 404, data: {} } });

        fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
        await waitFor(() => expect(screen.getByRole('heading', { name: 'The trash is empty' })).not.toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'Back to files' }));
        requests.getJson.mockRejectedValueOnce({
            response: { status: 500, data: { message: 'Wings is unreachable.' } },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
        await waitFor(() => expect(screen.getByText('Wings is unreachable.')).not.toBeNull());
        expect(screen.getByRole('button', { name: 'Try again' })).not.toBeNull();
    });

    test('with the trash disabled, deleting is permanent and requires typing the file name', async () => {
        setProviderConfig({ trash_enabled: false });
        const remove = vi.fn(resolved);
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({ entries: ENTRIES, selection: ['alpha.txt'], actions: makeActions({ remove }) }),
        });

        expect(screen.queryByRole('button', { name: 'Trash' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));

        const dialog = await screen.findByRole('dialog');
        expect(dialog.querySelector('label')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
            'Type alpha.txt to confirm.'
        );
        const confirm = within(dialog).getByRole('button', { name: 'Delete permanently' });
        expect(confirm).toHaveProperty('disabled', true);

        const input = within(dialog).getByLabelText(/to confirm/);
        fireEvent.change(input, { target: { value: 'alpha.tx' } });
        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.change(input, { target: { value: 'alpha.txt' } });
        expect(confirm).toHaveProperty('disabled', false);

        fireEvent.click(confirm);
        await waitFor(() => expect(remove).toHaveBeenCalledWith(['alpha.txt']));
    });
});

describe('file dialogs', () => {
    test('creates a folder from the New menu and keeps a server error in the dialog', async () => {
        const createDirectory = vi.fn().mockRejectedValueOnce({
            response: {
                status: 422,
                data: { errors: [{ detail: 'A folder with that name already exists.' }] },
            },
        });
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({ entries: ENTRIES, actions: makeActions({ createDirectory }) }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'New' }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'New folder' }));

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Create folder')).not.toBeNull();
        const input = within(dialog).getByLabelText('Name');
        fireEvent.change(input, { target: { value: 'worlds' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));

        await waitFor(() =>
            expect(within(dialog).getByRole('alert').textContent).toBe('A folder with that name already exists.')
        );
        expect(createDirectory).toHaveBeenCalledWith('worlds');
    });

    test('renames a file through the row menu with a validated name', async () => {
        const rename = vi.fn(resolved);
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({ entries: ENTRIES, actions: makeActions({ rename }) }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Actions for alpha.txt' }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));

        const dialog = await screen.findByRole('dialog');
        const input = within(dialog).getByLabelText('New name');
        expect(input).toHaveProperty('value', 'alpha.txt');

        fireEvent.change(input, { target: { value: '  ' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
        expect(await within(dialog).findByRole('alert')).toHaveProperty('textContent', 'Enter a name.');
        expect(rename).not.toHaveBeenCalled();

        fireEvent.change(input, { target: { value: 'renamed.txt' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
        await waitFor(() => expect(rename).toHaveBeenCalledWith([{ from: 'alpha.txt', to: 'renamed.txt' }]));
    });

    test('moves a file through the row menu with validation, preview and the SDK payload', async () => {
        const move = vi.fn(resolved);
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({ entries: ENTRIES, actions: makeActions({ move }) }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Actions for alpha.txt' }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Move' }));

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Move alpha.txt')).not.toBeNull();
        const input = within(dialog).getByLabelText('New name and location');
        expect(input).toHaveProperty('value', 'alpha.txt');
        expect(within(dialog).getByText('/home/container/alpha.txt')).not.toBeNull();

        fireEvent.change(input, { target: { value: '   ' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));
        expect(await within(dialog).findByRole('alert')).toHaveProperty('textContent', 'Enter a destination.');
        expect(move).not.toHaveBeenCalled();

        fireEvent.change(input, { target: { value: 'archive\\alpha.txt' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));
        expect(await within(dialog).findByRole('alert')).toHaveProperty(
            'textContent',
            'Enter a relative path using /, without \\ and no longer than 2048 characters.'
        );
        expect(move).not.toHaveBeenCalled();

        fireEvent.change(input, { target: { value: 'archive/alpha.txt' } });
        expect(within(dialog).getByText('/home/container/archive/alpha.txt')).not.toBeNull();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));
        await waitFor(() => expect(move).toHaveBeenCalledWith(['alpha.txt'], 'archive/alpha.txt'));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('moves the whole selection into a destination folder from the bulk bar', async () => {
        const move = vi.fn(resolved);
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({
                entries: ENTRIES,
                selection: ['alpha.txt', 'beta.txt'],
                actions: makeActions({ move }),
            }),
        });

        const toolbar = screen.getByRole('toolbar', { name: 'Selection actions' });
        fireEvent.click(within(toolbar).getByRole('button', { name: 'Move' }));

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Move 2 items')).not.toBeNull();
        const input = within(dialog).getByLabelText('Destination folder');
        expect(input).toHaveProperty('value', '');

        fireEvent.change(input, { target: { value: 'archive' } });
        expect(within(dialog).getByText('/home/container/archive')).not.toBeNull();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));
        await waitFor(() => expect(move).toHaveBeenCalledWith(['alpha.txt', 'beta.txt'], 'archive'));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('keeps the move dialog open with the server reason when the move fails', async () => {
        const move = vi.fn().mockRejectedValueOnce({
            response: { status: 422, data: { errors: [{ detail: 'A file with that name already exists.' }] } },
        });
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({ entries: ENTRIES, actions: makeActions({ move }) }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Actions for alpha.txt' }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Move' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByLabelText('New name and location'), { target: { value: 'beta.txt' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));

        expect(await within(dialog).findByRole('alert')).toHaveProperty(
            'textContent',
            'A file with that name already exists.'
        );
        expect(screen.getByRole('dialog')).toBe(dialog);
    });

    test('updates a file mode through the row menu with octal validation and the SDK payload', async () => {
        const chmod = vi.fn(resolved);
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({ entries: ENTRIES, actions: makeActions({ chmod }) }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Actions for alpha.txt' }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Permissions' }));

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Permissions for alpha.txt')).not.toBeNull();
        expect(within(dialog).getByText('Current mode: 0644')).not.toBeNull();
        const input = within(dialog).getByLabelText('Permission mode (octal)');
        expect(input).toHaveProperty('value', '0644');

        fireEvent.change(input, { target: { value: '999' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
        expect(await within(dialog).findByRole('alert')).toHaveProperty(
            'textContent',
            'Use three or four octal digits, such as 0644.'
        );
        expect(chmod).not.toHaveBeenCalled();

        fireEvent.change(input, { target: { value: '0755' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
        await waitFor(() => expect(chmod).toHaveBeenCalledWith([{ file: 'alpha.txt', mode: '0755' }]));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('updates the permissions of every selected item from the bulk bar', async () => {
        const chmod = vi.fn(resolved);
        rendered = renderView('server.files.manager', {
            themes,
            model: managerModel({
                entries: ENTRIES,
                selection: ['plugins', 'alpha.txt'],
                actions: makeActions({ chmod }),
            }),
        });

        const toolbar = screen.getByRole('toolbar', { name: 'Selection actions' });
        fireEvent.click(within(toolbar).getByRole('button', { name: 'Permissions' }));

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Permissions for 2 items')).not.toBeNull();
        const input = within(dialog).getByLabelText('Permission mode (octal)');
        expect(input).toHaveProperty('value', '');

        fireEvent.change(input, { target: { value: ' 0700 ' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
        await waitFor(() =>
            expect(chmod).toHaveBeenCalledWith([
                { file: 'plugins', mode: '0700' },
                { file: 'alpha.txt', mode: '0700' },
            ])
        );
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
});

describe('Spanish copy', () => {
    test('renders the files page in Spanish from the merged dictionary', () => {
        setTestLocale('es');
        rendered = renderView('server.files.manager', { themes, model: managerModel({ entries: ENTRIES }) });

        expect(screen.getByRole('button', { name: 'Nuevo' })).not.toBeNull();
        expect(screen.getByRole('tab', { name: 'Cuadrícula' })).not.toBeNull();
        expect(screen.getByRole('searchbox', { name: 'Buscar archivos y carpetas' })).not.toBeNull();
        expect(screen.getByRole('link', { name: /^plugins/ })).not.toBeNull();
    });
});

test('the server fixture still carries the expected UUID for the API assertions', () => {
    expect(createTestServer().attributes.uuid).toBe(SERVER_UUID);
});
