import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import {
    defineTheme,
    type ActivityEntry,
    type ActivityEventGroup,
    type ActivityLogModel,
} from '@pterodactyl/sdk/theme';
import { activityViews } from './index';
import { resetTestLocale, setTestLocale } from './testI18n';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const themes = [defineTheme({ views: activityViews })];
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
});

const eventGroups: readonly ActivityEventGroup[] = [
    {
        label: 'Power',
        options: [
            { value: 'server:power.start', label: 'Start', textLabel: 'Power · Start' },
            { value: 'server:power.stop', label: 'Stop', textLabel: 'Power · Stop' },
        ],
    },
    {
        label: 'File',
        options: [{ value: 'server:file.rename', label: 'Rename', textLabel: 'File · Rename' }],
    },
    {
        label: 'Auth',
        options: [{ value: 'auth:success', label: 'Success', textLabel: 'Auth · Success' }],
    },
];

const users = [
    { value: '1', label: 'alex (alex@example.test)' },
    { value: '2', label: 'sam (sam@example.test)' },
];

const entry = (overrides: Partial<ActivityEntry> = {}): ActivityEntry => ({
    id: 'e1',
    event: 'server:power.start',
    actor: { username: 'alex', email: 'alex@example.test', avatar: null },
    properties: {},
    hasMetadata: false,
    ip: '203.0.113.10',
    timestamp: '2026-10-12T12:19:00Z',
    api: false,
    sftp: false,
    userAgent: null,
    filter: { to: '/account/activity' },
    ...overrides,
});

const entries: readonly ActivityEntry[] = [
    entry(),
    entry({
        id: 'e2',
        event: 'server:power.stop',
        actor: { username: 'sam', email: 'sam@example.test', avatar: null },
        timestamp: '2026-10-12T12:20:00Z',
        api: true,
    }),
    entry({
        id: 'e3',
        event: 'server:file.rename',
        properties: { directory: '/datapacks', files: ['COBBLEVERSE.zip'] },
        timestamp: '2026-10-11T12:31:00Z',
        sftp: true,
    }),
    entry({
        id: 'e4',
        event: 'auth:success',
        actor: null,
        timestamp: '2026-10-10T12:00:00Z',
        ip: null,
    }),
];

function logModel(overrides: Partial<ActivityLogModel> = {}): ActivityLogModel {
    return {
        scope: 'server',
        entries,
        loading: false,
        error: null,
        retry: vi.fn(),
        pagination: { total: 4, count: 4, perPage: 25, currentPage: 1, totalPages: 1 },
        event: null,
        user: null,
        events: eventGroups,
        users,
        actions: {
            setEvent: vi.fn(),
            setUser: vi.fn(),
            clearFilters: vi.fn(),
            setPage: vi.fn(),
        },
        ...overrides,
    };
}

describe('activity.log', () => {
    test('groups entries by day and shows actor, event label, time, IP and access markers', () => {
        rendered = renderView('activity.log', { themes, model: logModel() });
        if (rendered === undefined) throw new Error('No render');

        expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
        expect(screen.getByText('Power · Start')).not.toBeNull();
        expect(screen.getByText('Power · Stop')).not.toBeNull();
        expect(screen.getByText('File · Rename')).not.toBeNull();
        expect(screen.getAllByText('alex').length).toBeGreaterThan(0);
        expect(screen.getByText('sam')).not.toBeNull();
        expect(screen.getByText('System')).not.toBeNull();
        expect(screen.getAllByText('203.0.113.10').length).toBeGreaterThan(0);
        expect(screen.getByText('API')).not.toBeNull();
        expect(screen.getByText('SFTP')).not.toBeNull();
        expect(rendered.container.querySelectorAll('time[datetime]')).toHaveLength(4);
        expect(screen.queryByRole('button', { name: 'View additional event metadata' })).toBeNull();
    });

    test('links each event label to the model-provided filter destination', () => {
        const filteredEntry = entry({
            id: 'f1',
            filter: {
                to: '/server/$id/activity',
                params: { id: 'srv-1' },
                search: { event: 'server:power.start' },
            },
        });
        rendered = renderView('activity.log', { themes, model: logModel({ entries: [filteredEntry] }) });

        const link = screen.getByRole('link', { name: 'Power · Start' });
        expect(link.getAttribute('href')).toBe('/server/srv-1/activity?event=server%3Apower.start');
        fireEvent.click(link);
    });

    test('opens the metadata dialog with the full event properties only when the entry has metadata', async () => {
        const properties = { identifier: 'ptlc_7hX2kQ9vLm', old: 'alex@old.test', new: 'alex@example.test' };
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                entries: [
                    entry({
                        id: 'm1',
                        event: 'user:api-key.create',
                        properties,
                        hasMetadata: true,
                        filter: { to: '/account/activity' },
                    }),
                ],
            }),
        });

        expect(screen.queryByRole('dialog')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'View additional event metadata' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Metadata')).not.toBeNull();
        expect(dialog.querySelector('pre')?.textContent).toBe(JSON.stringify(properties, null, 2));

        fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('shows the actor avatar and user-agent indicator when present, with graceful fallbacks', () => {
        const agent = 'Mozilla/5.0 (X11; Linux x86_64) Firefox/131.0';
        const picture = 'https://cdn.example.test/avatars/alex.png';
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                entries: [
                    entry({
                        id: 'a1',
                        actor: { username: 'alex', email: 'alex@example.test', avatar: picture },
                        userAgent: agent,
                    }),
                    entry({
                        id: 'a2',
                        actor: { username: 'sam', email: 'sam@example.test', avatar: null },
                        userAgent: null,
                        timestamp: '2026-10-12T12:20:00Z',
                    }),
                    entry({ id: 'a3', actor: null, timestamp: '2026-10-12T12:21:00Z' }),
                ],
            }),
        });
        if (rendered === undefined) throw new Error('No render');

        const avatars = rendered.container.querySelectorAll('[data-plasma-activity-avatar]');
        expect(avatars).toHaveLength(3);
        expect(avatars[0]?.querySelector('img')?.getAttribute('src')).toBe(picture);
        expect(avatars[1]?.querySelector('img')).toBeNull();
        expect(avatars[1]?.querySelector('svg')).not.toBeNull();
        expect(avatars[2]?.querySelector('svg')).not.toBeNull();

        const indicator = screen.getByRole('img', { name: `User agent: ${agent}` });
        expect(indicator.getAttribute('title')).toBe(agent);
        expect(screen.getAllByRole('img', { name: /^User agent:/ })).toHaveLength(1);
    });

    test('filters by event and user through the model and clears them', () => {
        const setEvent = vi.fn();
        const setUser = vi.fn();
        const clearFilters = vi.fn();
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                event: 'server:power.start',
                user: '2',
                actions: { setEvent, setUser, clearFilters, setPage: vi.fn() },
            }),
        });

        const eventSelect = screen.getByLabelText('Filter by event');
        const userSelect = screen.getByLabelText('Filter by user');
        expect(eventSelect).toHaveProperty('value', 'server:power.start');
        expect(userSelect).toHaveProperty('value', '2');

        fireEvent.change(eventSelect, { target: { value: 'server:file.rename' } });
        expect(setEvent).toHaveBeenCalledWith('server:file.rename');
        fireEvent.change(userSelect, { target: { value: '1' } });
        expect(setUser).toHaveBeenCalledWith('1');
        fireEvent.change(eventSelect, { target: { value: '' } });
        expect(setEvent).toHaveBeenLastCalledWith(null);

        fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
        expect(clearFilters).toHaveBeenCalledTimes(1);
    });

    test('shows the filtered empty state with a clear action', () => {
        const clearFilters = vi.fn();
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                entries: [],
                pagination: { total: 0, count: 0, perPage: 25, currentPage: 1, totalPages: 1 },
                event: 'server:power.start',
                actions: { setEvent: vi.fn(), setUser: vi.fn(), clearFilters, setPage: vi.fn() },
            }),
        });

        expect(screen.getByText('No matching activity')).not.toBeNull();
        expect(screen.getByText('No activity matches the selected filters.')).not.toBeNull();
        const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
        expect(clearButtons).toHaveLength(2);
        fireEvent.click(clearButtons[1]!);
        expect(clearFilters).toHaveBeenCalledTimes(1);
    });

    test('the account scope hides the user filter and uses its empty copy', () => {
        rendered = renderView('activity.log', { themes, model: logModel({ scope: 'account', users: null }) });

        expect(screen.queryByLabelText('Filter by user')).toBeNull();
        expect(screen.getByLabelText('Filter by event')).not.toBeNull();
    });

    test('shows the account empty state when the log has no entries', () => {
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                scope: 'account',
                users: null,
                entries: [],
                pagination: { total: 0, count: 0, perPage: 25, currentPage: 1, totalPages: 1 },
            }),
        });

        expect(screen.getByText('No activity yet')).not.toBeNull();
        expect(screen.getByText('Actions taken on your account will appear here.')).not.toBeNull();
    });

    test('the admin scope hides the user filter and uses the admin empty copy', () => {
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                scope: 'admin',
                users: null,
                entries: [],
                pagination: { total: 0, count: 0, perPage: 25, currentPage: 1, totalPages: 1 },
            }),
        });

        expect(screen.queryByLabelText('Filter by user')).toBeNull();
        expect(screen.getByLabelText('Filter by event')).not.toBeNull();
        expect(screen.getByText('No activity yet')).not.toBeNull();
        expect(screen.getByText('Actions taken through the admin panel will appear here.')).not.toBeNull();
    });

    test('pages through the log with the model pagination', () => {
        const setPage = vi.fn();
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                pagination: { total: 120, count: 25, perPage: 25, currentPage: 3, totalPages: 5 },
                actions: { setEvent: vi.fn(), setUser: vi.fn(), clearFilters: vi.fn(), setPage },
            }),
        });

        expect(screen.getByText('Showing 51–75 of 120 results')).not.toBeNull();
        expect(screen.getByText('Page 3 of 5')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
        expect(setPage).toHaveBeenCalledWith(4);
        fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
        expect(setPage).toHaveBeenCalledWith(2);
    });

    test('shows a loading skeleton while the first page loads', () => {
        rendered = renderView('activity.log', {
            themes,
            model: logModel({ entries: [], loading: true, pagination: null }),
        });

        expect(screen.getByRole('status', { name: 'Loading activity' })).not.toBeNull();
        expect(screen.getByLabelText('Filter by event')).not.toBeNull();
    });

    test('shows the engine error with a retry instead of an empty state', () => {
        const retry = vi.fn();
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                entries: [],
                pagination: null,
                error: 'Request failed with status code 500.',
                retry,
            }),
        });

        expect(screen.getByRole('alert')).not.toBeNull();
        expect(screen.getByText('Request failed with status code 500.')).not.toBeNull();
        expect(screen.queryByText('No activity yet')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledTimes(1);
    });

    test('renders the Spanish control labels from the activity group', () => {
        setTestLocale('es');
        rendered = renderView('activity.log', {
            themes,
            model: logModel({ entries: [entry({ id: 'es1', hasMetadata: true })] }),
        });
        expect(screen.getByLabelText('Filtrar por evento')).not.toBeNull();
        expect(screen.getByLabelText('Filtrar por usuario')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Ver metadatos adicionales del evento' })).not.toBeNull();
    });
});

describe('activity.log details', () => {
    test('Escape closes the metadata dialog', async () => {
        rendered = renderView('activity.log', { themes, model: logModel({ entries: [entry({ hasMetadata: true })] }) });

        fireEvent.click(screen.getByRole('button', { name: 'View additional event metadata' }));
        fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('names an event the filters do not list by its key, and an actor without a username by email', () => {
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                entries: [
                    entry({
                        event: 'billing:invoice.paid',
                        actor: { username: null, email: 'owner@example.test', avatar: null } as unknown as NonNullable<
                            ActivityEntry['actor']
                        >,
                    }),
                ],
            }),
        });

        expect(screen.getByRole('link', { name: 'billing:invoice.paid' })).not.toBeNull();
        expect(screen.getByText('owner@example.test')).not.toBeNull();
    });

    test('an option without its own text uses its label', () => {
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                entries: [entry()],
                events: [{ label: 'Power', options: [{ value: 'server:power.start', label: 'Start' }] }],
            }),
        });
        expect(screen.getByRole('link', { name: 'Start' })).not.toBeNull();
    });

    test('choosing all users removes that filter', () => {
        const setUser = vi.fn();
        const model = logModel({ user: '2' });
        rendered = renderView('activity.log', {
            themes,
            model: { ...model, actions: { ...model.actions, setUser } },
        });

        fireEvent.change(screen.getByLabelText('Filter by user'), { target: { value: '' } });
        expect(setUser).toHaveBeenCalledWith(null);
    });

    test('a page past the end keeps the way back without an impossible range', () => {
        const setPage = vi.fn();
        const model = logModel({
            entries: [],
            pagination: { total: 30, count: 0, perPage: 25, currentPage: 3, totalPages: 2 },
        });
        rendered = renderView('activity.log', { themes, model: { ...model, actions: { ...model.actions, setPage } } });

        expect(screen.queryByText(/^Showing/)).toBeNull();
        expect(screen.getByRole('button', { name: 'Next page' })).toHaveProperty('disabled', true);
        fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
        expect(setPage).toHaveBeenCalledWith(2);
    });

    test('the pages wait while another one loads', () => {
        rendered = renderView('activity.log', {
            themes,
            model: logModel({
                loading: true,
                pagination: { total: 75, count: 25, perPage: 25, currentPage: 2, totalPages: 3 },
            }),
        });
        expect(screen.getByRole('button', { name: 'Next page' })).toHaveProperty('disabled', true);
        expect(screen.getByRole('button', { name: 'Previous page' })).toHaveProperty('disabled', true);
        expect(screen.getByRole('region', { name: 'Recent events' }).getAttribute('aria-busy')).toBe('true');
    });
});

describe('page.server.activity', () => {
    test('renders the Stitch heading and the activity log block', () => {
        rendered = renderView('page.server.activity', { themes, fixture: 'default' });

        expect(screen.getByRole('heading', { level: 1, name: 'Activity log' })).not.toBeNull();
        expect(screen.getByText(/Chronological history of power, file and configuration actions/)).not.toBeNull();
        expect(screen.getByLabelText('Filter by event')).not.toBeNull();
        expect(screen.getAllByText('alex').length).toBeGreaterThan(0);
    });
});
