import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import {
    defineTheme,
    type PageStatusModel,
    type ServerDatabaseItem,
    type ServerDatabasesModel,
} from '@pterodactyl/sdk/theme';
import { databasesViews } from './index';
import { resetTestLocale, setTestLocale, translate } from '../activity/testI18n';
import { deferred } from '../activity/testSupport';

const copyText = vi.hoisted(() => vi.fn(async (_text: string) => true));

vi.mock('../ui/clipboard', () => ({ copyText }));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
const host = vi.hoisted((): { server: { attributes: { name: string } } | undefined } => ({ server: undefined }));

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast,
    useCurrentServer: () => host.server,
}));

vi.mock('../i18n', async () => {
    const { useTestT } = await import('../activity/testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const themes = [defineTheme({ views: databasesViews })];
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
    copyText.mockClear();
    toast.success.mockClear();
    toast.error.mockClear();
    host.server = undefined;
});

const database = (overrides: Partial<ServerDatabaseItem> = {}): ServerDatabaseItem => ({
    id: 'db-1',
    name: 's1_luckperms',
    shortName: 'luckperms',
    endpoint: 'db.priv.gmhost.es:3306',
    connectionsFrom: '%',
    username: 'u1_luckperms',
    password: 'q8V2mR7xL4',
    jdbc: 'jdbc:mysql://db.priv.gmhost.es:3306/s1_luckperms?user=u1_luckperms&password=q8V2mR7xL4',
    ...overrides,
});

function databasesModel(overrides: Partial<ServerDatabasesModel> = {}): ServerDatabasesModel {
    return {
        databases: [database()],
        loading: false,
        limit: 3,
        permissions: { create: true, update: true, delete: true, viewPassword: true },
        canCreate: true,
        rotating: [],
        validate: {
            name: (value) => (value.length >= 3 ? undefined : 'invalid'),
            connectionsFrom: (value) => (/^[\w\-/.%:]*$/.test(value) ? undefined : 'invalid'),
        },
        actions: {
            create: vi.fn(async () => undefined),
            rotatePassword: vi.fn(async () => undefined),
            remove: vi.fn(async () => undefined),
        },
        ...overrides,
    };
}

describe('server.databases', () => {
    test('renders each database with the real endpoint, user, connections and quota', () => {
        rendered = renderView('server.databases', { themes, model: databasesModel() });

        expect(screen.getByRole('heading', { level: 1, name: 'Databases' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 's1_luckperms' })).not.toBeNull();
        expect(
            screen.getByText('Endpoint: db.priv.gmhost.es:3306 · User: u1_luckperms · Connections from: %')
        ).not.toBeNull();
        expect(screen.getByText('1 of 3')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'New database' })).not.toBeNull();
    });

    test('creates a database from the model fields and validates the name first', async () => {
        const create = vi.fn(async () => undefined);
        rendered = renderView('server.databases', {
            themes,
            model: databasesModel({ actions: { ...databasesModel().actions, create } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'New database' }));
        const dialog = await screen.findByRole('dialog');

        fireEvent.click(within(dialog).getByRole('button', { name: 'Create database' }));
        expect(create).not.toHaveBeenCalled();
        expect(within(dialog).getByText(/Use 3 to 48 characters/)).not.toBeNull();

        fireEvent.change(within(dialog).getByLabelText('Database name'), {
            target: { value: 'luckperms_data' },
        });
        fireEvent.change(within(dialog).getByLabelText('Allowed connections'), {
            target: { value: '10.0.0.%' },
        });
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Create database' }));
        });

        await waitFor(() =>
            expect(create).toHaveBeenCalledWith({ name: 'luckperms_data', connectionsFrom: '10.0.0.%' })
        );
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('deleting is blocked until the exact database name is typed', async () => {
        const remove = vi.fn(async () => undefined);
        rendered = renderView('server.databases', {
            themes,
            model: databasesModel({ actions: { ...databasesModel().actions, remove } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Delete s1_luckperms' }));
        const dialog = await screen.findByRole('dialog');
        const confirm = within(dialog).getByRole('button', { name: 'Delete database' });

        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'luckpermsx' } });
        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 's1_luckperms' } });
        expect(confirm).toHaveProperty('disabled', false);

        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Delete database' }));
        });
        await waitFor(() => expect(remove).toHaveBeenCalledWith('db-1'));
    });

    test('deleting is also confirmed by the database short name', async () => {
        const remove = vi.fn(async () => undefined);
        rendered = renderView('server.databases', {
            themes,
            model: databasesModel({ actions: { ...databasesModel().actions, remove } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Delete s1_luckperms' }));
        const dialog = await screen.findByRole('dialog');
        const confirm = within(dialog).getByRole('button', { name: 'Delete database' });

        expect(dialog.textContent).toContain('Type s1_luckperms or luckperms to confirm permanent deletion.');
        fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'luckperms' } });
        expect(confirm).toHaveProperty('disabled', false);

        await act(async () => {
            fireEvent.click(confirm);
        });
        await waitFor(() => expect(remove).toHaveBeenCalledWith('db-1'));
    });

    test('copies the database name from the card with localized feedback', async () => {
        rendered = renderView('server.databases', { themes, model: databasesModel() });

        const copy = screen.getByRole('button', { name: 'Copy database name' });
        await act(async () => {
            fireEvent.click(copy);
        });

        await waitFor(() => expect(copyText).toHaveBeenCalledWith('s1_luckperms'));
    });

    test('rotates the password only after the confirmation', async () => {
        const rotatePassword = vi.fn(async () => undefined);
        rendered = renderView('server.databases', {
            themes,
            model: databasesModel({ actions: { ...databasesModel().actions, rotatePassword } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Rotate password for s1_luckperms' }));
        const dialog = await screen.findByRole('dialog');
        expect(rotatePassword).not.toHaveBeenCalled();

        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Rotate password' }));
        });
        await waitFor(() => expect(rotatePassword).toHaveBeenCalledWith('db-1'));
    });

    test('reveals and copies the password in the credentials dialog', async () => {
        rendered = renderView('server.databases', { themes, model: databasesModel() });

        fireEvent.click(screen.getByRole('button', { name: 'Credentials' }));
        const dialog = await screen.findByRole('dialog');

        expect(within(dialog).getByText('u1_luckperms')).not.toBeNull();
        expect(within(dialog).queryByText('q8V2mR7xL4')).toBeNull();
        expect(within(dialog).getByText(/password=••••••••/)).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Show password' }));
        expect(within(dialog).getByText('q8V2mR7xL4')).not.toBeNull();

        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Copy password' }));
        });
        await waitFor(() => expect(copyText).toHaveBeenCalledWith('q8V2mR7xL4'));
    });

    test('hides every mutation the viewer is not allowed to do', () => {
        rendered = renderView('server.databases', {
            themes,
            model: databasesModel({
                permissions: { create: false, update: false, delete: false, viewPassword: false },
                canCreate: false,
                databases: [database({ password: null })],
            }),
        });

        expect(screen.queryByRole('button', { name: 'New database' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Delete s1_luckperms' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Rotate password for s1_luckperms' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Credentials' }));
        expect(screen.getByText(/do not have permission to view/)).not.toBeNull();
    });

    test('renders the Spanish copy from the same i18n group', () => {
        setTestLocale('es');
        rendered = renderView('server.databases', { themes, model: databasesModel() });

        expect(screen.getByRole('heading', { level: 1, name: 'Bases de datos' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Nueva base de datos' })).not.toBeNull();
        expect(screen.getByText('1 de 3')).not.toBeNull();
    });
});

describe('page.server.databases', () => {
    const page = (overrides: Partial<PageStatusModel> = {}): PageStatusModel => ({
        loading: false,
        error: null,
        retry: vi.fn(),
        ...overrides,
    });

    test('shows the heading over a busy skeleton while loading', () => {
        rendered = renderView('page.server.databases', { themes, model: page({ loading: true }) });

        expect(screen.getByRole('heading', { level: 1, name: 'Databases' })).not.toBeNull();
        expect(screen.getByRole('status', { name: 'Loading databases' })).not.toBeNull();
    });

    test('shows the databases under a title with the name of the server once loaded', () => {
        host.server = { attributes: { name: 'Survival' } };
        rendered = renderView('page.server.databases', { themes, model: page() });

        expect(screen.getByRole('region', { name: 'Server databases' })).not.toBeNull();
        expect(screen.queryByRole('status', { name: 'Loading databases' })).toBeNull();
        expect(document.title).toBe('Survival | Databases');
    });

    test('a failure without a message still offers the retry', () => {
        rendered = renderView('page.server.databases', { themes, model: page({ error: '' }) });

        expect(screen.getByRole('alert').querySelector('p')).toBeNull();
        expect(screen.getByRole('button', { name: 'Try again' })).not.toBeNull();
    });

    test('shows the failure with a retry that calls the page model', () => {
        const retry = vi.fn();
        rendered = renderView('page.server.databases', {
            themes,
            model: page({ error: 'Request failed with status code 500.', retry }),
        });

        expect(screen.getByRole('alert')).not.toBeNull();
        expect(screen.getByText('Request failed with status code 500.')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledTimes(1);
    });
});

/** Renders the list with some of its actions replaced. */
function renderDatabases(
    actions: Partial<ServerDatabasesModel['actions']> = {},
    overrides: Partial<ServerDatabasesModel> = {}
): void {
    const model = databasesModel(overrides);
    rendered = renderView('server.databases', {
        themes,
        model: { ...model, actions: { ...model.actions, ...actions } },
    });
}

async function openDialog(trigger: string): Promise<HTMLElement> {
    fireEvent.click(screen.getByRole('button', { name: trigger }));

    return screen.findByRole('dialog');
}

async function press(scope: HTMLElement, name: string): Promise<void> {
    await act(async () => {
        fireEvent.click(within(scope).getByRole('button', { name }));
    });
}

const dialogClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

describe('delete and rotate confirmations', () => {
    const confirmations = [
        {
            action: 'remove',
            trigger: 'Delete s1_luckperms',
            confirm: 'Delete database',
            busy: 'Deleting',
            typed: true,
        },
        {
            action: 'rotatePassword',
            trigger: 'Rotate password for s1_luckperms',
            confirm: 'Rotate password',
            busy: 'Rotating',
            typed: false,
        },
    ] as const;

    async function confirm({ trigger, confirm: label, typed }: (typeof confirmations)[number]): Promise<HTMLElement> {
        const dialog = await openDialog(trigger);
        if (typed) fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 's1_luckperms' } });
        await press(dialog, label);

        return dialog;
    }

    test.each(confirmations)('$action keeps the dialog for another try when it fails', async (confirmation) => {
        const run = vi.fn(async () => Promise.reject(new Error('500')));
        renderDatabases({ [confirmation.action]: run });

        const dialog = await confirm(confirmation);
        await press(dialog, confirmation.confirm);

        expect(run).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('dialog')).not.toBeNull();
    });

    test.each(confirmations)('$action cannot be cancelled or repeated while it runs', async (confirmation) => {
        const request = deferred<undefined>();
        const run = vi.fn(() => request.promise);
        renderDatabases({ [confirmation.action]: run });

        const dialog = await confirm(confirmation);
        expect(within(dialog).getByRole('button', { name: confirmation.busy })).toHaveProperty('disabled', true);
        expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveProperty('disabled', true);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeNull();

        await act(async () => request.resolve(undefined));
        await dialogClosed();
        expect(run).toHaveBeenCalledTimes(1);
    });

    test.each(confirmations)('cancelling $action changes nothing', async ({ action, trigger }) => {
        const run = vi.fn(async () => undefined);
        renderDatabases({ [action]: run });

        const dialog = await openDialog(trigger);
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

        await dialogClosed();
        expect(run).not.toHaveBeenCalled();
    });

    test('a database without a short name is only confirmed by its full name', async () => {
        renderDatabases({}, { databases: [database({ shortName: '' })] });

        const dialog = await openDialog('Delete s1_luckperms');
        expect(dialog.textContent).toContain('Type s1_luckperms or s1_luckperms to confirm permanent deletion.');
        expect(within(dialog).getByRole('button', { name: 'Delete database' })).toHaveProperty('disabled', true);
    });

    test('a password that is already rotating cannot be rotated again', () => {
        renderDatabases({}, { rotating: ['db-1'] });

        const rotate = screen.getByRole('button', { name: 'Rotate password for s1_luckperms' });
        expect(rotate).toHaveProperty('disabled', true);
        expect(rotate.getAttribute('aria-busy')).toBe('true');
    });
});

describe('creating a database', () => {
    const connections = (dialog: HTMLElement) => within(dialog).getByLabelText('Allowed connections');
    const databaseName = (dialog: HTMLElement) => within(dialog).getByLabelText('Database name');

    test('refuses an invalid connection host and clears the error on edit', async () => {
        const create = vi.fn(async () => undefined);
        renderDatabases({ create });

        const dialog = await openDialog('New database');
        fireEvent.change(databaseName(dialog), { target: { value: 'economy' } });
        fireEvent.change(connections(dialog), { target: { value: 'not a host' } });
        await press(dialog, 'Create database');

        expect(create).not.toHaveBeenCalled();
        expect(connections(dialog).getAttribute('aria-invalid')).toBe('true');
        const message = document.getElementById(connections(dialog).getAttribute('aria-describedby')!);
        expect(message?.textContent).not.toBe('');
        expect(databaseName(dialog).getAttribute('aria-invalid')).toBeNull();

        fireEvent.change(connections(dialog), { target: { value: ' 10.0.0.1 ' } });
        expect(connections(dialog).getAttribute('aria-invalid')).toBeNull();
        await press(dialog, 'Create database');
        expect(create).toHaveBeenCalledWith({ name: 'economy', connectionsFrom: '10.0.0.1' });
    });

    test('keeps what was typed when the panel rejects it', async () => {
        renderDatabases({ create: async () => Promise.reject(new Error('500')) });

        const dialog = await openDialog('New database');
        fireEvent.change(databaseName(dialog), { target: { value: 'economy' } });
        await press(dialog, 'Create database');

        expect(databaseName(dialog)).toHaveProperty('value', 'economy');
        expect(within(dialog).getByRole('button', { name: 'Create database' })).toHaveProperty('disabled', false);
    });

    test('blocks the form while the request runs and sends it once', async () => {
        const request = deferred<undefined>();
        const create = vi.fn(() => request.promise);
        renderDatabases({ create });

        const dialog = await openDialog('New database');
        fireEvent.change(databaseName(dialog), { target: { value: 'economy' } });
        await press(dialog, 'Create database');

        expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveProperty('disabled', true);
        expect(databaseName(dialog)).toHaveProperty('disabled', true);
        fireEvent.submit(dialog.querySelector('form')!);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeNull();
        expect(create).toHaveBeenCalledTimes(1);

        await act(async () => request.resolve(undefined));
        await dialogClosed();
    });

    test('an empty list explains itself and offers the form', async () => {
        renderDatabases({}, { databases: [] });

        expect(screen.getByText('0 of 3')).not.toBeNull();
        const buttons = screen.getAllByRole('button', { name: 'New database' });
        expect(buttons).toHaveLength(2);
        fireEvent.click(buttons[1]!);
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        await dialogClosed();
    });

    test('a server without databases allowed offers no form', () => {
        renderDatabases({}, { databases: [], limit: 0, canCreate: false });

        expect(screen.queryByRole('button', { name: 'New database' })).toBeNull();
        expect(screen.queryByText(/ of 0$/)).toBeNull();
        expect(screen.getByText(translate('en', 'databases', 'usage_unavailable'))).not.toBeNull();
        expect(screen.getByText(translate('en', 'databases', 'empty_limit_zero'))).not.toBeNull();
    });
});

describe('connection details', () => {
    test('the password stays hidden in the JDBC string even when the URL encodes it', async () => {
        const password = 'q8+V@m=R7^x!';
        const query = new URLSearchParams({ user: 'u1_luckperms', password });
        const jdbc = `jdbc:mysql://db.priv.gmhost.es:3306/s1_luckperms?${query.toString()}`;
        renderDatabases({}, { databases: [database({ password, jdbc })] });

        const dialog = await openDialog('Credentials');
        expect(dialog.textContent).not.toContain(password);
        expect(dialog.textContent).not.toContain(query.toString().split('password=')[1]);
        expect(within(dialog).getByText(/\?user=u1_luckperms&password=••••••••$/)).not.toBeNull();
        expect(within(dialog).getByText('••••••••••••')).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Show password' }));
        expect(within(dialog).getByText(password)).not.toBeNull();
        expect(within(dialog).getByText(jdbc)).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Hide password' }));
        expect(within(dialog).queryByText(password)).toBeNull();
    });

    test('says that no password is set, unlike one the viewer may not see', async () => {
        renderDatabases({}, { databases: [database({ password: null })] });

        const dialog = await openDialog('Credentials');
        expect(within(dialog).getByText(translate('en', 'databases', 'password_not_set'))).not.toBeNull();
        expect(within(dialog).queryByRole('button', { name: 'Show password' })).toBeNull();
    });

    test('an empty connection host reads as any host', async () => {
        renderDatabases({}, { databases: [database({ connectionsFrom: '' })] });

        expect(screen.getByText(/Connections from: %$/)).not.toBeNull();
        const dialog = await openDialog('Credentials');
        expect(within(dialog).getByText('%')).not.toBeNull();
    });

    test('leads from the credentials to the rotation of the same database', async () => {
        const rotatePassword = vi.fn(async () => undefined);
        renderDatabases(
            { rotatePassword },
            { databases: [database(), database({ id: 'db-2', name: 's1_economy', shortName: 'economy' })] }
        );

        fireEvent.click(screen.getAllByRole('button', { name: 'Credentials' })[1]!);
        const credentials = await screen.findByRole('dialog');
        fireEvent.click(within(credentials).getByRole('button', { name: 'Rotate password' }));

        const confirmation = await screen.findByRole('dialog', { name: /s1_economy/ });
        await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
        await press(confirmation, 'Rotate password');
        expect(rotatePassword).toHaveBeenCalledWith('db-2');
    });

    test('closes without a request', async () => {
        renderDatabases();

        const dialog = await openDialog('Credentials');
        fireEvent.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!);
        await dialogClosed();
    });

    test('copies the host and says so', async () => {
        renderDatabases();
        await press(document.body, 'Copy host');

        expect(copyText).toHaveBeenCalledWith('db.priv.gmhost.es:3306');
        expect(toast.success).toHaveBeenCalledWith(translate('en', 'databases', 'host_copied'));
        expect(toast.error).not.toHaveBeenCalled();
    });

    test('says when the host could not be copied', async () => {
        copyText.mockResolvedValueOnce(false);
        renderDatabases();
        await press(document.body, 'Copy host');

        const field = translate('en', 'databases', 'field_host');
        expect(toast.error).toHaveBeenCalledWith(translate('en', 'databases', 'copy_failed', { field }));
        expect(toast.success).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: 'Copy host' })).toHaveProperty('disabled', false);
    });

    test('only names the engine of a MySQL connection', () => {
        renderDatabases({}, { databases: [database({ jdbc: 'jdbc:postgresql://db:5432/s1_luckperms' })] });
        expect(screen.queryByText('MySQL')).toBeNull();
    });
});

test('server.databases shows its skeleton while the list loads', () => {
    renderDatabases({}, { loading: true, databases: [] });

    expect(screen.getByRole('status', { name: 'Loading databases' })).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'New database' })).toBeNull();
});
