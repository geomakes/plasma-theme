import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import {
    defineTheme,
    type PageStatusModel,
    type ServerAllocationItem,
    type ServerAllocationsModel,
} from '@pterodactyl/sdk/theme';
import { networkViews } from './index';
import { resetTestLocale } from '../activity/testI18n';
import { deferred } from '../activity/testSupport';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('../activity/testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast,
}));

const themes = [defineTheme({ views: networkViews })];
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
    toast.success.mockClear();
});

const allocation = (overrides: Partial<ServerAllocationItem> = {}): ServerAllocationItem => ({
    id: 1,
    ip: '203.0.113.10',
    alias: null,
    address: '203.0.113.10',
    port: 25565,
    notes: null,
    primary: false,
    ...overrides,
});

function networkModel(overrides: Partial<ServerAllocationsModel> = {}): ServerAllocationsModel {
    return {
        allocations: [
            allocation({ id: 1, port: 25565, primary: true, notes: 'Game port' }),
            allocation({ id: 2, port: 25575, notes: 'RCON' }),
            allocation({ id: 3, port: 8123, alias: 'play.example.com', address: 'play.example.com' }),
        ],
        loading: false,
        limit: 5,
        permissions: { create: true, update: true, delete: true },
        canManage: true,
        canCreate: true,
        actions: {
            create: vi.fn(async () => undefined),
            setPrimary: vi.fn(async () => undefined),
            setNotes: vi.fn(async () => undefined),
            remove: vi.fn(async () => undefined),
        },
        ...overrides,
    };
}

describe('server.allocations', () => {
    test('renders hostnames, ports, aliases, notes and the quota', () => {
        rendered = renderView('server.allocations', { themes, model: networkModel() });

        expect(screen.getByRole('heading', { level: 1, name: 'Port allocations' })).not.toBeNull();
        expect(screen.getByText('3 of 5')).not.toBeNull();
        expect(screen.getByText('play.example.com')).not.toBeNull();
        expect(screen.getByLabelText('Notes for 203.0.113.10:25575')).toHaveProperty('value', 'RCON');
        expect(screen.getByText('Primary')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Create allocation' })).not.toBeNull();
    });

    test('makes a non-primary allocation primary through the model', async () => {
        const setPrimary = vi.fn(async () => undefined);
        rendered = renderView('server.allocations', {
            themes,
            model: networkModel({ actions: { ...networkModel().actions, setPrimary } }),
        });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Make 203.0.113.10:25575 primary' }));
        });
        await waitFor(() => expect(setPrimary).toHaveBeenCalledWith(2));
    });

    test('saves edited notes on blur', async () => {
        const setNotes = vi.fn(async () => undefined);
        rendered = renderView('server.allocations', {
            themes,
            model: networkModel({ actions: { ...networkModel().actions, setNotes } }),
        });

        const notes = screen.getByLabelText('Notes for 203.0.113.10:25575');
        fireEvent.change(notes, { target: { value: 'RCON updated' } });
        await act(async () => {
            fireEvent.blur(notes);
        });
        await waitFor(() => expect(setNotes).toHaveBeenCalledWith(2, 'RCON updated'));
    });

    test('removes a non-primary allocation only after confirming; the primary has no delete', async () => {
        const remove = vi.fn(async () => undefined);
        rendered = renderView('server.allocations', {
            themes,
            model: networkModel({ actions: { ...networkModel().actions, remove } }),
        });

        expect(screen.queryByRole('button', { name: 'Remove allocation 203.0.113.10:25565' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Remove allocation 203.0.113.10:25575' }));
        const dialog = await screen.findByRole('dialog');
        expect(remove).not.toHaveBeenCalled();

        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Remove allocation' }));
        });
        await waitFor(() => expect(remove).toHaveBeenCalledWith(2));
    });

    test('creates an allocation from the node with the model action', async () => {
        const create = vi.fn(async () => undefined);
        rendered = renderView('server.allocations', {
            themes,
            model: networkModel({ actions: { ...networkModel().actions, create } }),
        });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Create allocation' }));
        });
        await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    });

    test('does not offer mutation controls to a read-only or unmanaged server', () => {
        rendered = renderView('server.allocations', {
            themes,
            model: networkModel({
                limit: 0,
                canManage: false,
                canCreate: false,
                permissions: { create: false, update: false, delete: false },
                allocations: [allocation({ id: 1, primary: true, notes: 'Game port' })],
            }),
        });

        expect(screen.getByText(/managed by an administrator/)).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Create allocation' })).toBeNull();
        expect(screen.queryByRole('button', { name: /Make .* primary/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /Remove allocation/ })).toBeNull();
        expect(screen.queryByRole('textbox')).toBeNull();
        expect(screen.getByText('Game port')).not.toBeNull();
    });

    test('shows an empty state with the create action when there are no allocations', async () => {
        const create = vi.fn(async () => undefined);
        rendered = renderView('server.allocations', {
            themes,
            model: networkModel({
                allocations: [],
                actions: { ...networkModel().actions, create },
            }),
        });

        expect(screen.getByText('No allocations')).not.toBeNull();
        const buttons = screen.getAllByRole('button', { name: 'Create allocation' });
        expect(buttons).toHaveLength(2);
        await act(async () => {
            fireEvent.click(buttons[0]!);
        });
        await waitFor(() => expect(create).toHaveBeenCalled());
    });
});

describe('page.server.network', () => {
    const page = (overrides: Partial<PageStatusModel> = {}): PageStatusModel => ({
        loading: false,
        error: null,
        retry: vi.fn(),
        ...overrides,
    });

    test('shows the heading over a busy skeleton while loading', () => {
        rendered = renderView('page.server.network', { themes, model: page({ loading: true }) });

        expect(screen.getByRole('heading', { level: 1, name: 'Port allocations' })).not.toBeNull();
        expect(screen.getByRole('status', { name: 'Loading network allocations' })).not.toBeNull();
    });

    test('shows the allocations once loaded', () => {
        rendered = renderView('page.server.network', { themes, model: page() });

        expect(screen.getByRole('region', { name: 'Network allocations' })).not.toBeNull();
        expect(screen.queryByRole('status', { name: 'Loading network allocations' })).toBeNull();
        expect(document.title).toBe('Port allocations');
    });

    test('shows the failure with a retry that calls the page model', () => {
        const retry = vi.fn();
        rendered = renderView('page.server.network', {
            themes,
            model: page({ error: 'Request failed with status code 500.', retry }),
        });

        expect(screen.getByRole('alert')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledTimes(1);
    });
});

/** Renders the allocations with some of the actions replaced. */
function renderNetwork(
    actions: Partial<ServerAllocationsModel['actions']> = {},
    overrides: Partial<ServerAllocationsModel> = {}
): void {
    const model = networkModel(overrides);
    rendered = renderView('server.allocations', {
        themes,
        model: { ...model, actions: { ...model.actions, ...actions } },
    });
}

const failing = () => vi.fn(async () => Promise.reject(new Error('500')));

async function click(element: HTMLElement): Promise<void> {
    await act(async () => {
        fireEvent.click(element);
    });
}

describe('notes', () => {
    const notes = () => screen.getByLabelText('Notes for 203.0.113.10:25575');
    const blur = () =>
        act(async () => {
            fireEvent.blur(notes());
        });

    test('Enter leaves the field and saves the trimmed note', async () => {
        const setNotes = vi.fn(async () => undefined);
        renderNetwork({ setNotes });

        notes().focus();
        fireEvent.change(notes(), { target: { value: '  Remote console ' } });
        await act(async () => {
            fireEvent.keyDown(notes(), { key: 'Enter' });
        });

        expect(document.activeElement).not.toBe(notes());
        expect(setNotes.mock.calls).toEqual([[2, 'Remote console']]);
        expect(toast.success).toHaveBeenCalledWith('Notes saved.');
    });

    test('other keys keep the field focused', () => {
        renderNetwork();

        notes().focus();
        fireEvent.keyDown(notes(), { key: 'a' });
        expect(document.activeElement).toBe(notes());
    });

    test('an unchanged note is not sent', async () => {
        const setNotes = vi.fn(async () => undefined);
        renderNetwork({ setNotes });

        fireEvent.change(notes(), { target: { value: ' RCON ' } });
        await blur();
        expect(setNotes).not.toHaveBeenCalled();
    });

    test('a rejected note goes back to the stored one', async () => {
        const setNotes = failing();
        renderNetwork({ setNotes });

        fireEvent.change(notes(), { target: { value: 'Other' } });
        await blur();

        expect(setNotes).toHaveBeenCalledTimes(1);
        expect(notes()).toHaveProperty('value', 'RCON');
        expect(notes()).toHaveProperty('disabled', false);
        expect(toast.success).not.toHaveBeenCalled();
    });

    test('is locked while it saves and sent once', async () => {
        const request = deferred<undefined>();
        const setNotes = vi.fn(() => request.promise);
        renderNetwork({ setNotes });

        fireEvent.change(notes(), { target: { value: 'Other' } });
        await blur();
        await blur();

        expect(notes()).toHaveProperty('disabled', true);
        expect(setNotes).toHaveBeenCalledTimes(1);
        await act(async () => request.resolve(undefined));
        expect(notes()).toHaveProperty('disabled', false);
    });

    test('a viewer who may not edit is told when there is none', () => {
        renderNetwork(
            {},
            { permissions: { create: false, update: false, delete: false }, allocations: [allocation({ notes: null })] }
        );
        expect(screen.getByText('No notes')).not.toBeNull();
    });
});

describe('allocation requests', () => {
    test('only one allocation is made primary at a time', async () => {
        const request = deferred<undefined>();
        const setPrimary = vi.fn(() => request.promise);
        renderNetwork({ setPrimary });

        const second = screen.getByRole('button', { name: 'Make 203.0.113.10:25575 primary' });
        await click(second);
        expect(second).toHaveProperty('disabled', true);
        expect(second.textContent).toBe('Setting primary');
        await click(screen.getByRole('button', { name: 'Make play.example.com:8123 primary' }));
        expect(setPrimary.mock.calls).toEqual([[2]]);

        await act(async () => request.resolve(undefined));
        expect(second.textContent).toBe('Make primary');
    });

    test('a rejected primary can be tried again', async () => {
        const setPrimary = failing();
        renderNetwork({ setPrimary });

        const button = screen.getByRole('button', { name: 'Make 203.0.113.10:25575 primary' });
        await click(button);
        await click(button);
        expect(setPrimary).toHaveBeenCalledTimes(2);
    });

    test('a running creation is announced and a rejected one can be tried again', async () => {
        const request = deferred<undefined>();
        const create = vi.fn(() => request.promise);
        renderNetwork({ create });

        await click(screen.getByRole('button', { name: 'Create allocation' }));
        expect(screen.getByRole('button', { name: 'Creating' })).toHaveProperty('disabled', true);

        await act(async () => request.reject(new Error('500')));
        expect(screen.getByRole('button', { name: 'Create allocation' })).toHaveProperty('disabled', false);
    });

    test('both create buttons of an empty server are busy together', async () => {
        const create = vi.fn(() => deferred<undefined>().promise);
        renderNetwork({ create }, { allocations: [] });

        await click(screen.getAllByRole('button', { name: 'Create allocation' })[1]!);
        const busy = screen.getAllByRole('button', { name: 'Creating' });
        expect(busy.map((button) => (button as HTMLButtonElement).disabled)).toEqual([true, true]);
        expect(create).toHaveBeenCalledTimes(1);
    });

    test('an empty server that may not create offers no button', () => {
        renderNetwork({}, { allocations: [], canCreate: false });
        expect(screen.getByRole('heading', { name: 'No allocations' })).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Create allocation' })).toBeNull();
    });
});

describe('removing an allocation', () => {
    async function openRemoval(): Promise<HTMLElement> {
        fireEvent.click(screen.getByRole('button', { name: 'Remove allocation play.example.com:8123' }));

        return screen.findByRole('dialog');
    }

    test('Cancel keeps it', async () => {
        const remove = vi.fn(async () => undefined);
        renderNetwork({ remove });

        const dialog = await openRemoval();
        expect(within(dialog).getByText('Remove allocation play.example.com:8123?')).not.toBeNull();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(remove).not.toHaveBeenCalled();
    });

    test('a rejected removal keeps the dialog for another try', async () => {
        const remove = failing();
        renderNetwork({ remove });

        const dialog = await openRemoval();
        await click(within(dialog).getByRole('button', { name: 'Remove allocation' }));
        await click(within(dialog).getByRole('button', { name: 'Remove allocation' }));
        expect(remove.mock.calls).toEqual([[3], [3]]);
        expect(screen.queryByRole('dialog')).not.toBeNull();
    });

    test('cannot be cancelled while it runs and closes afterwards', async () => {
        const request = deferred<undefined>();
        renderNetwork({ remove: () => request.promise });

        const dialog = await openRemoval();
        await click(within(dialog).getByRole('button', { name: 'Remove allocation' }));
        expect(within(dialog).getByRole('button', { name: 'Removing' })).toHaveProperty('disabled', true);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeNull();

        await act(async () => request.resolve(undefined));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
});

test('server.allocations shows its skeleton while the list loads', () => {
    renderNetwork({}, { loading: true, allocations: [] });

    expect(screen.getByRole('status', { name: 'Loading network allocations' })).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Create allocation' })).toBeNull();
});
