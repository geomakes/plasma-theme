import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import {
    createTestServer,
    createTestServerCard,
    preloadTheme,
    renderView,
    type RenderedView,
} from '@pterodactyl/sdk/testing';
import { defineTheme, Slot, type ServerCardModel, type ServerCardState, type ViewProps } from '@pterodactyl/sdk/theme';
import { dashboardViews } from './index';
import { parseServerResource } from './dashboardApi';
import { resetTestLocale, setTestLocale } from './testI18n';

// `renderView` mounts a view without the Panel's ExtensionMount; the dictionary-backed `useT`.
vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const eggs = vi.hoisted(() => ({ images: {} as Record<string, string> }));

vi.mock('./dashboardApi', async (importOriginal) => {
    const actual = await importOriginal<typeof import('./dashboardApi')>();
    return { ...actual, useEggImages: () => ({ data: eggs.images }) };
});

const themes = [defineTheme({ views: dashboardViews })];
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
    eggs.images = {};
    Reflect.deleteProperty(window, 'SiteConfiguration');
});

function serverWithEgg(
    options: {
        readonly name?: string;
        readonly identifier?: string;
        readonly owner?: boolean;
        readonly permissions?: string[];
    } = {}
): Server {
    const base = createTestServer({
        name: options.name ?? 'Survival',
        identifier: options.identifier ?? 'a1b2c3d4',
        uuid: 'a1b2c3d4-0000-4000-8000-000000000001',
        owner: options.owner ?? true,
        permissions: options.permissions ?? ['*'],
        eggTags: ['minecraft'],
    });

    return parseServerResource({
        ...base,
        attributes: {
            ...base.attributes,
            description: 'A vanilla world.',
            node: 'EU 01',
            relationships: { egg: { object: 'egg', attributes: { uuid: 'egg-1' } } },
        },
    });
}

function cardModel(overrides: Partial<ServerCardModel> = {}): ServerCardModel {
    return createTestServerCard({
        identifier: 'a1b2c3d4',
        uuid: 'a1b2c3d4-0000-4000-8000-000000000001',
        name: 'Survival',
        description: 'A vanilla world.',
        address: '127.0.0.1:25565',
        ...overrides,
    });
}

function mountCard(
    options: {
        readonly model?: ServerCardModel;
        readonly server?: Server;
        readonly fixture?: string;
    } = {}
): { readonly root: HTMLElement; readonly model: ServerCardModel } {
    const model = options.model ?? cardModel();
    const server = options.server ?? serverWithEgg({ name: model.name, identifier: model.identifier });
    rendered = renderView('dashboard.serverCard', {
        themes,
        input: { server },
        ...(options.fixture === undefined ? { model } : { fixture: options.fixture }),
    });
    const root = rendered.container.querySelector<HTMLElement>('[data-plasma-server-card="card"]');
    if (root === null) throw new Error('No server card root');

    return { root, model };
}

const OFFLINE_STATE: ServerCardState = {
    kind: 'ready',
    power: 'offline',
    cpu: { value: 0, limit: 100, alarm: null },
    memory: { value: 0, limit: 1024 ** 3, alarm: null },
    disk: { value: 800 * 1024 ** 2, limit: 2048 * 1024 ** 2, alarm: null },
};

function metricValues(root: HTMLElement): (string | null)[] {
    return Array.from(root.querySelectorAll('[data-plasma-metric-value]')).map((value) => value.textContent);
}

describe('dashboard.serverCard', () => {
    test('draws the Stitch card from the model: console title link, address, status and three limits', () => {
        const { root } = mountCard();

        expect(within(root).getByRole('link', { name: 'Survival' }).getAttribute('href')).toBe('/server/a1b2c3d4');
        expect(root.textContent).toContain('127.0.0.1:25565');
        // A plain word: no pill around it and no dot before it.
        const status = within(root).getByRole('status');
        expect(status.textContent).toBe('Running');
        expect(status.childElementCount).toBe(0);
        expect(status.className).not.toMatch(/\b(?:bg-|rounded|border)/);
        expect(root.textContent).toContain('CPU');
        expect(root.textContent).toContain('12%');
        expect(root.textContent).toContain('of 100% limit');
        expect(root.textContent).toContain('Memory');
        expect(root.textContent).toContain('256 MiB');
        expect(root.textContent).toContain('of 1 GiB limit');
        expect(root.textContent).toContain('Disk');
        expect(root.textContent).toContain('512 MiB');
        expect(root.textContent).toContain('of 2 GiB limit');
        expect(root.querySelectorAll('[role="meter"]')).toHaveLength(3);
        const cpu = within(root).getByRole('meter', { name: 'CPU usage' });
        expect(cpu.getAttribute('aria-valuenow')).toBe('12');
        expect(cpu.getAttribute('aria-valuemax')).toBe('100');
        expect(cpu.getAttribute('aria-valuetext')).toBe('12% of 100%');
        expect(
            within(root)
                .getByRole('link', { name: /Open console/ })
                .getAttribute('href')
        ).toBe('/server/a1b2c3d4');
    });

    test('power actions follow the model: Start is enabled offline, Restart and Stop while running', () => {
        const actions = { start: vi.fn(), stop: vi.fn(), restart: vi.fn() };
        const running = cardModel({ actions });
        const { root } = mountCard({ model: running });

        expect(within(root).getByRole<HTMLButtonElement>('button', { name: 'Start Survival' }).disabled).toBe(true);
        const restart = within(root).getByRole<HTMLButtonElement>('button', { name: 'Restart Survival' });
        const stop = within(root).getByRole<HTMLButtonElement>('button', { name: 'Stop Survival' });
        expect(restart.disabled).toBe(false);
        expect(stop.disabled).toBe(false);
        fireEvent.click(restart);
        fireEvent.click(stop);
        expect(actions.restart).toHaveBeenCalledTimes(1);
        expect(actions.stop).toHaveBeenCalledTimes(1);
        expect(actions.start).not.toHaveBeenCalled();
        expect(within(root).getByRole('group', { name: 'Power controls for Survival' })).not.toBeNull();
    });

    test('an offline server enables Start and disables Restart and Stop', () => {
        const { root } = mountCard({ model: cardModel({ state: OFFLINE_STATE }) });

        expect(within(root).getByRole<HTMLButtonElement>('button', { name: 'Start Survival' }).disabled).toBe(false);
        expect(within(root).getByRole<HTMLButtonElement>('button', { name: 'Restart Survival' }).disabled).toBe(true);
        expect(within(root).getByRole<HTMLButtonElement>('button', { name: 'Stop Survival' }).disabled).toBe(true);
        expect(root.textContent).toContain('Offline');
    });

    test('only power actions the model grants are rendered; console access gates its links', () => {
        const server = serverWithEgg({ permissions: ['control.start'] });
        const model: ServerCardModel = cardModel({
            permissions: { start: true, stop: false, restart: false, console: false },
        });
        const { root } = mountCard({ model, server });

        expect(within(root).getByRole('button', { name: 'Start Survival' })).not.toBeNull();
        expect(within(root).queryByRole('button', { name: 'Restart Survival' })).toBeNull();
        expect(within(root).queryByRole('button', { name: 'Stop Survival' })).toBeNull();
        expect(within(root).queryByRole('link', { name: 'Survival' })).toBeNull();
        expect(within(root).queryByRole('link', { name: /Open console/ })).toBeNull();
        expect(root.textContent).toContain('Survival');
    });

    test('while a power signal is in flight every allowed action is disabled', () => {
        const { root } = mountCard({ model: cardModel({ sending: true }) });

        for (const name of ['Start Survival', 'Restart Survival', 'Stop Survival']) {
            expect(within(root).getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true);
        }
        expect(within(root).getByRole('group', { name: 'Power controls for Survival' }).getAttribute('aria-busy')).toBe(
            'true'
        );
    });

    test('a suspended server shows its reason, no meters and disabled actions', () => {
        const { root } = mountCard({ model: cardModel({ state: { kind: 'unavailable', reason: 'suspended' } }) });

        expect(root.textContent).toContain('Suspended');
        expect(root.querySelectorAll('[role="meter"]')).toHaveLength(0);
        expect(root.textContent).toContain('Usage is not available for this server.');
        for (const name of ['Start Survival', 'Restart Survival', 'Stop Survival']) {
            expect(within(root).getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true);
        }
        expect(root.getAttribute('data-plasma-state')).toBe('unavailable');
    });

    test('a loading model keeps the card shape with a usage skeleton and disabled actions', () => {
        const server = createTestServer({ name: 'Survival', identifier: 'a1b2c3d4' });
        const { root } = mountCard({ model: cardModel({ state: { kind: 'loading' }, address: null }), server });

        expect(within(root).getByRole('status', { name: 'Loading usage for Survival' })).not.toBeNull();
        expect(root.textContent).toContain('Checking');
        expect(root.textContent).not.toContain('No address');
        expect(root.querySelectorAll('[role="meter"]')).toHaveLength(0);
        for (const name of ['Start Survival', 'Restart Survival', 'Stop Survival']) {
            expect(within(root).getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true);
        }
        expect(root.getAttribute('data-plasma-state')).toBe('loading');
    });

    test('alarm metrics carry their tone and an honest bar width', () => {
        const model: ServerCardModel = {
            ...cardModel(),
            state: {
                kind: 'ready',
                power: 'running',
                cpu: { value: 85, limit: 100, alarm: 'warning' },
                memory: { value: 95 * 1024 ** 3, limit: 100 * 1024 ** 3, alarm: 'danger' },
                disk: { value: 10 * 1024 ** 3, limit: 0, alarm: null },
            },
        };
        const { root } = mountCard({ model });

        expect(root.querySelectorAll('[data-plasma-alarm="warning"]')).toHaveLength(1);
        expect(root.querySelectorAll('[data-plasma-alarm="danger"]')).toHaveLength(1);
        const cpu = within(root).getByRole('meter', { name: 'CPU usage' });
        expect(cpu.firstElementChild?.getAttribute('style')).toContain('width: 85%');
        expect(cpu.parentElement?.textContent).toContain('85%');
        expect(cpu.parentElement?.textContent).toContain('of 100% limit');
        const memory = within(root).getByRole('meter', { name: 'Memory usage' });
        expect(memory.firstElementChild?.getAttribute('style')).toContain('width: 95%');
        expect(within(root).queryByRole('meter', { name: 'Disk usage' })).toBeNull();
        expect(root.textContent).toContain('Unlimited');
    });

    test('egg artwork fades under the card when the egg-images map has a safe image and stays absent otherwise', () => {
        eggs.images = { 'egg-1': '/art/minecraft.png' };
        const withArt = mountCard();

        const banner = withArt.root.querySelector('.plasma-server-card-art');
        expect(banner?.getAttribute('aria-hidden')).toBe('true');
        expect(banner?.querySelector('img')?.getAttribute('src')).toBe('/art/minecraft.png');
        expect(banner?.querySelector('img')?.getAttribute('alt')).toBe('');

        eggs.images = {};
        const withoutArt = mountCard();
        expect(withoutArt.root.querySelector('.plasma-server-card-art')).toBeNull();
        expect(withoutArt.root.querySelector('img')).toBeNull();

        eggs.images = { 'egg-1': 'javascript:alert(1)' };
        const unsafe = mountCard();
        expect(unsafe.root.querySelector('.plasma-server-card-art')).toBeNull();
    });

    test('a broken artwork image falls back to the flat card surface', async () => {
        eggs.images = { 'egg-1': '/art/broken.png' };
        const { root } = mountCard();
        const image = root.querySelector('img');
        if (image === null) throw new Error('Expected artwork');

        fireEvent.error(image);
        await waitFor(() => expect(root.querySelector('img')).toBeNull());
        expect(root.querySelector('.plasma-server-card-art')).toBeNull();
    });

    test('the actions menu links to the console, files and settings for an owner', async () => {
        const { root } = mountCard();
        fireEvent.click(within(root).getByRole('button', { name: 'Actions for Survival' }));

        expect((await screen.findByRole('menuitem', { name: 'Console' })).getAttribute('href')).toBe(
            '/server/a1b2c3d4'
        );
        expect(screen.getByRole('menuitem', { name: 'Files' }).getAttribute('href')).toBe('/server/a1b2c3d4/files');
        expect(screen.getByRole('menuitem', { name: 'Settings' }).getAttribute('href')).toBe(
            '/server/a1b2c3d4/settings'
        );
    });

    test('a subuser without file or settings grants only sees the console entry', async () => {
        const server = serverWithEgg({
            owner: false,
            permissions: ['control.console', 'control.start', 'control.stop', 'control.restart'],
        });
        const { root } = mountCard({ server });
        fireEvent.click(within(root).getByRole('button', { name: 'Actions for Survival' }));

        expect(await screen.findByRole('menuitem', { name: 'Console' })).not.toBeNull();
        expect(screen.queryByRole('menuitem', { name: 'Files' })).toBeNull();
        expect(screen.queryByRole('menuitem', { name: 'Settings' })).toBeNull();
    });

    test('renders the translated Spanish card', () => {
        setTestLocale('es');
        const { root } = mountCard();

        expect(within(root).getByRole('status').textContent).toBe('En ejecución');
        expect(root.textContent).toContain('Memoria');
        expect(root.textContent).toContain('Disco');
        expect(root.textContent).toContain('de 100% límite');
        expect(within(root).getByRole('button', { name: 'Reiniciar Survival' })).not.toBeNull();
        expect(within(root).getByRole('link', { name: /Abrir consola/ })).not.toBeNull();
    });

    test('shows the server description when it is set and omits it when empty', () => {
        const withDescription = mountCard();
        expect(within(withDescription.root).getByText('A vanilla world.')).not.toBeNull();

        const withoutDescription = mountCard({ model: cardModel({ description: null }) });
        expect(within(withoutDescription.root).queryByText('A vanilla world.')).toBeNull();

        const blankDescription = mountCard({ model: cardModel({ description: '' }) });
        expect(within(blankDescription.root).queryByText('A vanilla world.')).toBeNull();
    });

    test('composes the identity, address and metrics child views so an extension layer can replace one', () => {
        const Identity = ({ model, server }: ViewProps<'dashboard.serverCard.identity'>) => (
            <div data-testid='custom-identity'>
                {model.name} ({model.description}) [{server.attributes.identifier}]
                <Slot name='dashboard.serverRow.name.after' data={server} />
            </div>
        );
        const Address = ({ model }: ViewProps<'dashboard.serverCard.address'>) => (
            <div data-testid='custom-address'>{model.address}</div>
        );
        const Metrics = ({ model }: ViewProps<'dashboard.serverCard.metrics'>) => (
            <div data-testid='custom-metrics'>{model.state.kind}</div>
        );
        const extension = defineTheme({
            views: {
                'dashboard.serverCard.identity': Identity,
                'dashboard.serverCard.address': Address,
                'dashboard.serverCard.metrics': Metrics,
            },
        });

        rendered = renderView('dashboard.serverCard', {
            themes: [defineTheme({ views: dashboardViews }), extension],
            input: { server: serverWithEgg() },
            model: cardModel(),
        });

        expect(screen.getByTestId('custom-identity').textContent).toContain('Survival (A vanilla world.) [a1b2c3d4]');
        expect(screen.getByTestId('custom-address').textContent).toBe('127.0.0.1:25565');
        expect(screen.getByTestId('custom-metrics').textContent).toBe('ready');
        expect(rendered.container.querySelector('[data-plasma-server-card="card"]')).not.toBeNull();
    });

    test('renders the dashboard.serverRow.name.after slot next to the card name', () => {
        const server = serverWithEgg();
        rendered = renderView('dashboard.serverCard', {
            themes,
            input: { server },
            model: cardModel(),
            slots: {
                'dashboard.serverRow.name.after': ({ data }) => (
                    <span data-testid='name-after'>after-{data.attributes.name}</span>
                ),
            },
        });

        const heading = screen.getByRole('heading', { name: 'Survival' });
        const after = screen.getByTestId('name-after');
        expect(after.textContent).toBe('after-Survival');
        expect(heading.parentElement?.contains(after)).toBe(true);
        expect(heading.parentElement?.lastElementChild).toBe(after);
    });

    test('without any grant there are no power controls, no console links and no menu', () => {
        const { root } = mountCard({
            model: cardModel({ permissions: { start: false, stop: false, restart: false, console: false } }),
            server: serverWithEgg({ owner: false, permissions: [] }),
        });

        expect(within(root).queryByRole('group', { name: 'Power controls for Survival' })).toBeNull();
        expect(within(root).queryByRole('button')).toBeNull();
        expect(within(root).queryByRole('link')).toBeNull();
    });

    test('Restart and Stop are drawn without Start when only those are granted', () => {
        const { root } = mountCard({
            model: cardModel({ permissions: { start: false, stop: true, restart: true, console: true } }),
        });

        expect(
            within(within(root).getByRole('group', { name: 'Power controls for Survival' }))
                .getAllByRole('button')
                .map((button) => button.getAttribute('aria-label'))
        ).toEqual(['Restart Survival', 'Stop Survival']);
    });

    test('readings keep one decimal, and a zero reading uses the unit of its limit', () => {
        const model = cardModel({
            state: {
                kind: 'ready',
                power: 'running',
                cpu: { value: 42.34, limit: 150, alarm: null },
                memory: { value: 0, limit: 2 * 1024 ** 3, alarm: null },
                disk: { value: 0, limit: 500, alarm: null },
            },
        });
        const { root } = mountCard({ model });

        expect(metricValues(root)).toEqual(['42.3%', '0 GiB', '0 Bytes']);
    });

    test('a zero reading without a limit has no meter', () => {
        const model = cardModel({
            state: { ...OFFLINE_STATE, memory: { value: 0, limit: 0, alarm: null } },
        });
        const { root } = mountCard({ model });

        expect(metricValues(root)[1]).toBe('0 Bytes');
        expect(within(root).queryByRole('meter', { name: 'Memory usage' })).toBeNull();
    });

    test('a reading above its limit fills the bar but never overflows it', () => {
        const model = cardModel({
            state: { ...OFFLINE_STATE, power: 'running', cpu: { value: 180, limit: 100, alarm: 'danger' } },
        });
        const { root } = mountCard({ model });
        const cpu = within(root).getByRole('meter', { name: 'CPU usage' });

        expect(cpu.getAttribute('aria-valuenow')).toBe('100');
        expect(cpu.firstElementChild?.getAttribute('style')).toContain('width: 100%');
        expect(metricValues(root)[0]).toBe('180%');
    });

    test('says that a server has no address instead of leaving the line blank', () => {
        const { root } = mountCard({ model: cardModel({ address: null }) });

        expect(within(root).getByText('No address')).not.toBeNull();
    });

    describe('server_card: detailed', () => {
        beforeEach(() =>
            Reflect.set(window, 'SiteConfiguration', { theme: { settings: { server_card: 'detailed' } } })
        );

        const quickLinks = (root: HTMLElement) =>
            within(within(root).getByRole('navigation', { name: 'Actions for Survival' }))
                .getAllByRole('link')
                .map((link) => [link.textContent, link.getAttribute('href')]);

        test('shows the sections of the server as visible links', () => {
            const { root } = mountCard();

            expect(quickLinks(root)).toEqual([
                ['Console', '/server/a1b2c3d4'],
                ['Files', '/server/a1b2c3d4/files'],
                ['Settings', '/server/a1b2c3d4/settings'],
            ]);
        });

        test('lists only the sections the visitor may open', () => {
            const { root } = mountCard({
                model: cardModel({ permissions: { start: false, stop: false, restart: false, console: false } }),
                server: serverWithEgg({ owner: false, permissions: ['file.read'] }),
            });

            expect(quickLinks(root)).toEqual([['Files', '/server/a1b2c3d4/files']]);
        });

        test('draws no empty navigation for a visitor without any section', () => {
            const { root } = mountCard({
                model: cardModel({ permissions: { start: true, stop: false, restart: false, console: false } }),
                server: serverWithEgg({ owner: false, permissions: [] }),
            });

            expect(within(root).queryByRole('navigation')).toBeNull();
        });
    });
});
