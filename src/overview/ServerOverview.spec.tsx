import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import { http, serverResourcesQueryOptions, type SdkServer as Server, type SdkServerResources } from '@pterodactyl/sdk';
import {
    createExtensionTestHost,
    createTestServer,
    preloadTheme,
    renderWithTheme,
    type ExtensionTestHost,
    type RenderedView,
} from '@pterodactyl/sdk/testing';
import { defineTheme } from '@pterodactyl/sdk/theme';
import type { ServerStatsModel } from '@pterodactyl/sdk/theme';
import { setProviderConfig } from '../core/configStore';
import { resetThemeOverlay, setThemeSettingsPreview } from '../core/themeOverlay';
import { ServerStats } from '../console/ServerStats';
import { overviewViews } from './index';
import { consoleViews } from '../console';
import { powerViews } from '../power';
import ServerOverview from './ServerOverview';
import { ServerPresentationProvider } from './serverPresentation';
import { resetTestLocale } from './testI18n';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const themes = [defineTheme({ views: { ...overviewViews, ...consoleViews, ...powerViews } })];
const UUID = '500e0505-a8b9-4e11-94c2-112233445566';
const GiB = 1024 ** 3;

let rendered: RenderedView | undefined;
let host: ExtensionTestHost | undefined;

// Announcements and billing are requests of their own; here they stay unanswered instead of reaching the network.
const adapter = http.defaults.adapter;
beforeAll(() => {
    http.defaults.adapter = () => new Promise(() => undefined);
});
afterAll(() => {
    if (adapter === undefined) Reflect.deleteProperty(http.defaults, 'adapter');
    else http.defaults.adapter = adapter;
});

beforeAll(() => preloadTheme(themes));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    host?.dispose();
    host = undefined;
    resetTestLocale();
    setProviderConfig({});
    act(() => resetThemeOverlay());
    vi.unstubAllGlobals();
});

function server(
    options: {
        readonly owner?: boolean;
        readonly permissions?: readonly string[];
        readonly status?: Server['attributes']['status'];
    } = {}
): Server {
    const base = createTestServer({
        identifier: 'a1b2c3d4',
        uuid: UUID,
        name: 'Poke-Oldies Cobbleverse',
        owner: options.owner ?? true,
        permissions: [...(options.permissions ?? ['*'])],
        ...(options.status === undefined ? {} : { status: options.status }),
    });

    return {
        ...base,
        attributes: {
            ...base.attributes,
            node: 'privado (EU-West)',
            sftp_details: { ip: 'priv.gmhost.es', port: 2022 },
            relationships: {
                allocations: {
                    object: 'list',
                    data: [
                        {
                            object: 'allocation',
                            attributes: {
                                id: 1,
                                ip: '15.235.85.50',
                                ip_alias: 'poke-oldies.gmhost.es',
                                port: 25566,
                                notes: null,
                                is_default: true,
                            },
                        },
                    ],
                },
            },
        },
    };
}

function resource(state: 'running' | 'offline', uptime: number): SdkServerResources {
    return {
        object: 'stats',
        attributes: {
            current_state: state,
            is_suspended: false,
            resources: {
                memory_bytes: GiB,
                cpu_absolute: 12.5,
                disk_bytes: 2 * GiB,
                network_rx_bytes: 1234,
                network_tx_bytes: 5678,
                uptime,
            },
        },
    };
}

function mount(
    options: { readonly server?: Server; readonly state?: 'running' | 'offline'; readonly uptime?: number } = {}
): void {
    const current = options.server ?? server();
    const currentHost = createExtensionTestHost({ server: current });
    host = currentHost;
    const key = serverResourcesQueryOptions(current.attributes.uuid).queryKey;
    currentHost.queryClient.setQueryDefaults(key, { staleTime: Number.POSITIVE_INFINITY });
    currentHost.queryClient.setQueryData(key, resource(options.state ?? 'running', options.uptime ?? 464_460_000));
    rendered = renderWithTheme(
        <currentHost.Wrapper>
            <ServerOverview />
        </currentHost.Wrapper>,
        { themes }
    );
}

describe('dashboard screen', () => {
    test('renders the Stitch dashboard from the server model, live state and permissions', async () => {
        mount({ server: server({ permissions: ['*'] }) });
        if (rendered === undefined) throw new Error('No render');

        expect(await screen.findByRole('heading', { name: 'Poke-Oldies Cobbleverse' })).not.toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
        expect(screen.queryByText('Running')).toBeNull();
        expect(screen.getByText('Up 5d 9h 1m')).not.toBeNull();
        expect(screen.getByRole('link', { name: 'Servers' })).not.toBeNull();
        expect(screen.getByText('privado (EU-West)')).not.toBeNull();

        const power = screen.getByRole('group', { name: 'Power controls for Poke-Oldies Cobbleverse' });
        expect(within(power).getByRole('button', { name: 'Start' })).not.toBeNull();
        expect(within(power).getByRole('button', { name: 'Restart' })).not.toBeNull();
        expect(within(power).getByRole('button', { name: 'Stop' })).not.toBeNull();

        const stats = rendered.container.querySelector<HTMLElement>('[data-plasma-stats="dashboard"]');
        if (stats === null) throw new Error('No dashboard stats');
        expect(stats.querySelectorAll('.plasma-stat')).toHaveLength(4);
        expect(within(stats).getByText('CPU')).not.toBeNull();
        expect(within(stats).getByText('Memory')).not.toBeNull();
        expect(within(stats).getByText('Disk')).not.toBeNull();
        expect(within(stats).getByText('Address')).not.toBeNull();
        expect(stats.textContent).toContain('poke-oldies.gmhost.es:25566');
        expect(within(stats).getByRole('button', { name: 'Copy server address' })).not.toBeNull();

        expect(rendered.container.querySelectorAll('.plasma-chart-card')).toHaveLength(3);
        expect(screen.getByRole('heading', { name: 'CPU load' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Memory' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Network' })).not.toBeNull();

        expect(screen.getByRole('heading', { name: 'Server information' })).not.toBeNull();
        expect(screen.getByText('SFTP connection')).not.toBeNull();
        expect(screen.getByText('sftp://priv.gmhost.es:2022')).not.toBeNull();
        expect(screen.getByText('Server ID')).not.toBeNull();
        expect(screen.getByTitle(UUID)).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Copy server UUID' })).not.toBeNull();

        expect(screen.getByRole('heading', { name: 'Quick actions' })).not.toBeNull();
        expect(screen.getByRole('link', { name: /Console/ }).getAttribute('href')).toBe('/server/a1b2c3d4');
        expect(screen.getByRole('link', { name: /Files/ }).getAttribute('href')).toBe('/server/a1b2c3d4/files');
        expect(screen.getByRole('link', { name: /Backups/ }).getAttribute('href')).toBe('/server/a1b2c3d4/backups');
        expect(screen.getByRole('link', { name: /Settings/ }).getAttribute('href')).toBe('/server/a1b2c3d4/settings');
        expect(document.title).toBe('Poke-Oldies Cobbleverse | Dashboard');
    });

    test('gates the quick actions by the real server permissions', async () => {
        mount({ server: server({ owner: false, permissions: ['file.*'] }) });

        expect(await screen.findByRole('link', { name: /Console/ })).not.toBeNull();
        expect(screen.getByRole('link', { name: /Files/ })).not.toBeNull();
        expect(screen.queryByRole('link', { name: /Backups/ })).toBeNull();
        expect(screen.queryByRole('link', { name: /Settings/ })).toBeNull();
    });

    test('a subuser without file access gets no way into the files', async () => {
        mount({ server: server({ owner: false, permissions: ['backup.read'] }) });

        expect(await screen.findByRole('link', { name: /Backups/ })).not.toBeNull();
        expect(screen.queryByRole('link', { name: /Files/ })).toBeNull();
    });

    test('shows the offline fallback and keeps disk and address', async () => {
        mount({ state: 'offline', uptime: 0 });

        expect((await screen.findAllByText('—')).length).toBeGreaterThan(0);
        const stats = rendered?.container.querySelector<HTMLElement>('[data-plasma-stats="dashboard"]');
        if (stats === null || stats === undefined) throw new Error('No dashboard stats');
        const cpu = stats.querySelector<HTMLElement>('[data-plasma-stat="cpu"]');
        const memory = stats.querySelector<HTMLElement>('[data-plasma-stat="memory"]');
        const disk = stats.querySelector<HTMLElement>('[data-plasma-stat="disk"]');
        expect(cpu?.textContent).toContain('Offline');
        expect(memory?.textContent).toContain('Offline');
        expect(disk).not.toBeNull();
        expect(stats.textContent).toContain('poke-oldies.gmhost.es:25566');
        expect(within(stats).queryByRole('meter', { name: 'CPU usage' })).toBeNull();
        expect(within(stats).getByRole('meter', { name: 'Disk usage' })).not.toBeNull();
    });

    test('leaves the conflict state to the shell and shows the configured footer text', async () => {
        setProviderConfig({ copyright_text: 'Example Host © 2026' });
        mount({ server: server({ status: 'installing' }) });

        expect(await screen.findByText('Example Host © 2026')).not.toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
        expect(screen.queryByText('Installing')).toBeNull();
    });
});

describe('optional parts of the dashboard', () => {
    test('shows the players of a Java server beside the connection when the setting is on', async () => {
        vi.stubGlobal('fetch', () =>
            Promise.resolve(new Response(JSON.stringify({ online: true, players: { online: 3, max: 20 } })))
        );
        setProviderConfig({ player_count_enabled: true, player_count_placement: 'stat_block' });
        const base = server();
        mount({ server: { ...base, attributes: { ...base.attributes, egg_tags: ['minecraft'] } } });

        expect(await screen.findByText('Active players')).not.toBeNull();
        expect(await screen.findByTitle('Players: 3 / 20')).not.toBeNull();
    });

    test('an address the panel does not know is said, not invented', async () => {
        const base = server();
        const attributes = { ...base.attributes, relationships: {} };
        mount({ server: { ...base, attributes } as Server });

        expect(await screen.findByText('No address')).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Copy server address' })).toBeNull();
        expect(screen.queryByText('Active players')).toBeNull();
    });

    test('the header draws the artwork of the egg only when the setting asks for it', async () => {
        const header = () => rendered?.container.querySelector<HTMLElement>('header[data-plasma-server-bg]');
        mount();
        await screen.findByRole('heading', { name: 'Poke-Oldies Cobbleverse' });
        act(() => {
            host?.queryClient.setQueryData(['plasma', 'egg-images'], { 'egg-uuid': '/files/egg.png' });
            host?.queryClient.setQueryData(['plasma', 'server-egg', UUID], 'egg-uuid');
        });
        expect(header()?.dataset.plasmaServerBg).toBe('solid');
        expect(header()?.style.backgroundImage).toBe('');

        act(() => setThemeSettingsPreview({ server_page_background: 'egg' }));
        expect(header()?.dataset.plasmaServerBg).toBe('egg');
        expect(header()?.style.backgroundImage).toContain('/files/egg.png');
    });
});

describe('dashboard stats model', () => {
    const model = (overrides: Partial<ServerStatsModel> = {}): ServerStatsModel => ({
        state: 'running',
        address: 'poke-oldies.gmhost.es:25566',
        uptime: 464_460_000,
        cpu: { value: 37.52, limit: 100, alarm: null },
        memory: { value: 1.4 * GiB, limit: 2 * GiB, alarm: null },
        disk: { value: 3.2 * GiB, limit: 10 * GiB, alarm: null },
        network: { rx: 48_234_112, tx: 9_812_004 },
        ...overrides,
    });

    function renderStats(stats: ServerStatsModel): HTMLElement {
        const view = renderWithTheme(
            <ServerPresentationProvider value='dashboard'>
                <ServerStats model={stats} Default={() => null} />
            </ServerPresentationProvider>,
            { themes }
        );
        rendered = view;
        const root = view.container.querySelector<HTMLElement>('[data-plasma-stats="dashboard"]');
        if (root === null) throw new Error('No dashboard stat cards');

        return root;
    }

    test('draws four dashboard cards with real values, limits, meters and copy action', () => {
        const root = renderStats(model());

        expect(root.querySelectorAll('.plasma-stat')).toHaveLength(4);
        expect(root.querySelector<HTMLElement>('[data-plasma-stat="cpu"]')?.textContent).toContain('37.52%');
        expect(root.querySelector<HTMLElement>('[data-plasma-stat="cpu"]')?.textContent).toContain('/ 100%');
        expect(root.querySelector<HTMLElement>('[data-plasma-stat="memory"]')?.textContent).toContain('1.4 GiB');
        expect(root.querySelector<HTMLElement>('[data-plasma-stat="memory"]')?.textContent).toContain('/ 2 GiB');
        expect(root.querySelector<HTMLElement>('[data-plasma-stat="disk"]')?.textContent).toContain('3.2 GiB');
        expect(root.querySelector<HTMLElement>('[data-plasma-stat="address"]')?.textContent).toContain(
            'poke-oldies.gmhost.es:25566'
        );
        expect(within(root).getByRole('meter', { name: 'CPU usage' }).getAttribute('aria-valuenow')).toBe('38');
        expect(within(root).getByRole('button', { name: 'Copy server address' })).not.toBeNull();
    });

    test('an unlimited server says so and has no meters', () => {
        const root = renderStats(
            model({
                cpu: { value: 137.5, limit: 0, alarm: null },
                memory: { value: GiB, limit: 0, alarm: null },
                disk: { value: GiB, limit: 0, alarm: null },
            })
        );

        expect(root.querySelector('[data-plasma-stat="cpu"]')?.textContent).toContain('137.50%');
        for (const stat of ['cpu', 'memory', 'disk']) {
            expect(root.querySelector(`[data-plasma-stat="${stat}"]`)?.textContent).toContain('/ unlimited');
        }
        expect(within(root).queryByRole('meter')).toBeNull();
    });

    test('marks alarm metrics and keeps disk while offline', () => {
        let root = renderStats(
            model({
                cpu: { value: 96, limit: 100, alarm: 'danger' },
                memory: { value: 1.7 * GiB, limit: 2 * GiB, alarm: 'warning' },
            })
        );
        expect(root.querySelectorAll('.plasma-stat[data-plasma-alarm="danger"]')).toHaveLength(1);
        expect(root.querySelectorAll('.plasma-stat[data-plasma-alarm="warning"]')).toHaveLength(1);

        rendered?.unmount();
        root = renderStats(
            model({
                state: 'offline',
                uptime: 0,
                cpu: { value: 0, limit: 100, alarm: null },
                memory: { value: 0, limit: 2 * GiB, alarm: null },
            })
        );
        expect(root.querySelector<HTMLElement>('[data-plasma-stat="cpu"]')?.textContent).toContain('Offline');
        expect(root.querySelector<HTMLElement>('[data-plasma-stat="memory"]')?.textContent).toContain('Offline');
        expect(root.querySelector<HTMLElement>('[data-plasma-stat="disk"]')?.textContent).toContain('3.2 GiB');
        expect(within(root).queryByRole('meter', { name: 'CPU usage' })).toBeNull();
        expect(within(root).getByRole('meter', { name: 'Disk usage' })).not.toBeNull();
    });
});
