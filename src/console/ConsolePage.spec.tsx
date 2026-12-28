import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
    bytesToString,
    http,
    queryClient,
    serverResourcesQueryOptions,
    type SdkServerResources,
} from '@pterodactyl/sdk';
import { createTestServer, preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme, type ViewProps } from '@pterodactyl/sdk/theme';
import type { ServerConsoleCommand, ServerConsoleModel, ServerTerminalModel } from '@pterodactyl/sdk/theme';
import { consoleViews } from './index';
import { setProviderConfig } from '../core/configStore';
import { overviewViews } from '../overview';
import { powerViews } from '../power';
import PowerHost from '../power/PowerHost';
import type { ServerFrameSectionProps } from '../shell/serverFrame';
import { resetTestLocale } from '../overview/testI18n';

declare global {
    interface Window {
        SiteConfiguration?: { theme?: { settings?: Record<string, unknown> } };
    }
}

vi.mock('../i18n', async () => {
    const { useTestT } = await import('../overview/testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const consoleViewMap = { ...consoleViews, ...overviewViews, ...powerViews };
const themes = [defineTheme({ views: consoleViewMap })];

/** A test layer that mounts the shell's one `PowerHost`, like ServerLayout's frame section. */
function WithShellHost({ Default }: ViewProps<'page.server.console'>) {
    return (
        <>
            <Default />
            <PowerHost {...({} as ServerFrameSectionProps)} />
        </>
    );
}

const shellThemes = [
    defineTheme({ views: consoleViewMap }),
    defineTheme({ views: { 'page.server.console': WithShellHost } }),
];
const FIXTURE_UUID = '11111111-1111-4111-8111-111111111111';
const GiB = 1024 ** 3;
let rendered: RenderedView | undefined;

// Announcements and billing are requests of their own; here they stay unanswered instead of reaching the network.
const adapter = http.defaults.adapter;
beforeAll(() => {
    http.defaults.adapter = () => new Promise(() => undefined);
});
afterAll(() => {
    if (adapter === undefined) Reflect.deleteProperty(http.defaults, 'adapter');
    else http.defaults.adapter = adapter;
});

beforeAll(async () => {
    await Promise.all([preloadTheme(themes), preloadTheme(shellThemes)]);
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    delete window.SiteConfiguration;
    resetTestLocale();
    setProviderConfig({});
    queryClient.clear();
});

function seedResources(state: 'running' | 'offline', uptime = 93_780_000): void {
    const resource: SdkServerResources = {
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
                uptime: state === 'running' ? uptime : 0,
            },
        },
    };
    const key = serverResourcesQueryOptions(FIXTURE_UUID).queryKey;
    queryClient.setQueryDefaults(key, { staleTime: Number.POSITIVE_INFINITY });
    queryClient.setQueryData(key, resource);
}

function terminalModel(
    command: Partial<ServerConsoleCommand> = {},
    overrides: Partial<ServerTerminalModel> = {}
): ServerTerminalModel {
    return {
        Terminal: () => <div data-testid='terminal-canvas' />,
        loading: false,
        failed: false,
        retry: vi.fn(),
        scrolledUp: false,
        scrollToBottom: vi.fn(),
        command: {
            allowed: true,
            disabled: false,
            value: '',
            history: ['say Hello', 'list'],
            setValue: vi.fn(),
            previous: vi.fn(),
            next: vi.fn(),
            submit: vi.fn(),
            ...command,
        },
        ...overrides,
    };
}

function statTile(root: HTMLElement, key: string): HTMLElement {
    const tile = root.querySelector<HTMLElement>(`[data-plasma-stat="${key}"]`);
    if (tile === null) throw new Error(`No ${key} stat tile`);

    return tile;
}

describe('server.stats', () => {
    test('draws the Stitch console tiles with values, limits, address and copy action', () => {
        rendered = renderView('server.stats', { themes, fixture: 'running' });
        const root = rendered.container.querySelector<HTMLElement>('[data-plasma-stats="console"]');
        if (root === null) throw new Error('No stat row');

        expect(root.getAttribute('data-plasma-stat-card')).toBe('default');
        expect(root.querySelectorAll('.plasma-stat')).toHaveLength(5);
        expect(statTile(root, 'address').textContent).toContain('203.0.113.10:25565');
        expect(statTile(root, 'cpu').textContent).toContain('37.52%');
        expect(statTile(root, 'cpu').textContent).toContain('/ 100%');
        expect(statTile(root, 'memory').textContent).toContain('1.4 GiB');
        expect(statTile(root, 'memory').textContent).toContain('/ 2 GiB');
        expect(statTile(root, 'disk').textContent).toContain('3.2 GiB');
        expect(statTile(root, 'disk').textContent).toContain('/ 10 GiB');
        expect(statTile(root, 'network').textContent).toContain(bytesToString(48_234_112));
        expect(statTile(root, 'network').textContent).toContain(bytesToString(9_812_004));
        expect(within(root).getByRole('button', { name: 'Copy server address' })).not.toBeNull();
        expect(within(root).getByRole('meter', { name: 'CPU usage' }).getAttribute('aria-valuenow')).toBe('38');
    });

    test('marks alarm metrics with warning and danger tones', () => {
        rendered = renderView('server.stats', { themes, fixture: 'alarms' });
        const root = rendered.container.querySelector<HTMLElement>('[data-plasma-stats="console"]');

        expect(root?.querySelectorAll('.plasma-stat[data-plasma-alarm="danger"]')).toHaveLength(2);
        expect(root?.querySelectorAll('.plasma-stat[data-plasma-alarm="warning"]')).toHaveLength(1);
    });

    test('shows Offline for CPU, memory and network while offline, keeping disk and address', () => {
        rendered = renderView('server.stats', { themes, fixture: 'offline' });
        const root = rendered.container.querySelector<HTMLElement>('[data-plasma-stats="console"]');
        if (root === null) throw new Error('No stat row');

        expect(root.getAttribute('data-plasma-state')).toBe('offline');
        expect(statTile(root, 'cpu').textContent).toContain('Offline');
        expect(statTile(root, 'memory').textContent).toContain('Offline');
        expect(statTile(root, 'network').textContent).toContain('Offline');
        expect(statTile(root, 'disk').textContent).toContain('3.2 GiB');
        expect(statTile(root, 'address').textContent).toContain('203.0.113.10:25565');
        expect(root.querySelectorAll('[data-plasma-alarm]')).toHaveLength(0);
        expect(within(root).queryByRole('meter', { name: 'CPU usage' })).toBeNull();
        expect(within(root).queryByRole('meter', { name: 'Memory usage' })).toBeNull();
        expect(within(root).getByRole('meter', { name: 'Disk usage' })).not.toBeNull();
    });

    test('shows unlimited limits and a missing address without inventing values', () => {
        rendered = renderView('server.stats', { themes, fixture: 'unlimited' });
        const root = rendered.container.querySelector<HTMLElement>('[data-plasma-stats="console"]');
        if (root === null) throw new Error('No stat row');
        const text = root.textContent ?? '';

        expect(text).toContain('137.50%');
        expect(text).toContain('unlimited');
        expect(text).toContain('No address');
        expect(text).not.toContain('203.0.113.10');
        expect(within(root).queryByRole('button', { name: 'Copy server address' })).toBeNull();
    });

    test.each(['default', 'centered', 'minimal', 'gradient', 'split'])('reflects stat_card=%s', (variant) => {
        window.SiteConfiguration = { theme: { settings: { stat_card: variant } } };
        rendered = renderView('server.stats', { themes, fixture: 'running' });
        const root = rendered.container.querySelector<HTMLElement>('[data-plasma-stats="console"]');

        expect(root?.getAttribute('data-plasma-stat-card')).toBe(variant);
    });
});

describe('server.terminal', () => {
    test('sends commands, steps history and recalls a history entry', () => {
        const setValue = vi.fn();
        const submit = vi.fn();
        const previous = vi.fn();
        const next = vi.fn();
        const model = terminalModel({ setValue, submit, previous, next });
        rendered = renderView('server.terminal', { themes, model });
        const input = screen.getByRole('textbox', { name: 'Console command' });

        fireEvent.change(input, { target: { value: 'say hi' } });
        expect(setValue).toHaveBeenCalledWith('say hi');
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(submit).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(input, { key: 'ArrowUp' });
        expect(previous).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(input, { key: 'ArrowDown' });
        expect(next).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Send' }));
        expect(submit).toHaveBeenCalledTimes(2);

        fireEvent.click(screen.getByRole('button', { name: 'Command history' }));
        fireEvent.click(screen.getByRole('button', { name: 'say Hello' }));
        expect(setValue).toHaveBeenCalledWith('say Hello');
    });

    test('shows the failed state with a working retry and hides the command line when read-only', () => {
        const retry = vi.fn();
        rendered = renderView('server.terminal', { themes, model: terminalModel({}, { failed: true, retry }) });
        expect(screen.getByRole('alert').textContent).toContain('The console could not be loaded.');
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledTimes(1);

        rendered = renderView('server.terminal', { themes, model: terminalModel({ allowed: false }) });
        expect(screen.queryByRole('textbox', { name: 'Console command' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Command history' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    });

    test('offers scroll-to-bottom when the reader is scrolled up', () => {
        const scrollToBottom = vi.fn();
        rendered = renderView('server.terminal', {
            themes,
            model: terminalModel({}, { scrolledUp: true, scrollToBottom }),
        });
        fireEvent.click(screen.getByRole('button', { name: 'Scroll to bottom' }));
        expect(scrollToBottom).toHaveBeenCalledTimes(1);
    });
});

describe('server.terminal command line', () => {
    const show = (command: Partial<ServerConsoleCommand> = {}, overrides: Partial<ServerTerminalModel> = {}) => {
        rendered = renderView('server.terminal', { themes, model: terminalModel(command, overrides) });

        return rendered.container.querySelector<HTMLElement>('.plasma-terminal')!;
    };
    const settings = (values: Record<string, unknown>) => {
        window.SiteConfiguration = { theme: { settings: values } };
    };
    const historyButton = () => screen.getByRole('button', { name: 'Command history' });
    const historyPanel = () => screen.queryByRole('group', { name: 'Command history' });

    test('typing keys belong to the input: only Enter and the up arrow are taken over', () => {
        const submit = vi.fn();
        const previous = vi.fn();
        const next = vi.fn();
        show({ submit, previous, next });
        const input = screen.getByRole('textbox', { name: 'Console command' });

        expect(fireEvent.keyDown(input, { key: 'a' })).toBe(true);
        expect([submit, previous, next].map((spy) => spy.mock.calls.length)).toEqual([0, 0, 0]);
        expect(fireEvent.keyDown(input, { key: 'ArrowUp' })).toBe(false);
        expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false);
        expect([submit, previous, next].map((spy) => spy.mock.calls.length)).toEqual([1, 1, 0]);
    });

    test('choosing a history entry fills the command, closes the menu and returns to the input', () => {
        const setValue = vi.fn();
        show({ setValue });
        fireEvent.click(historyButton());
        expect(historyButton().getAttribute('aria-expanded')).toBe('true');

        fireEvent.click(screen.getByRole('button', { name: 'list' }));

        expect(setValue).toHaveBeenCalledWith('list');
        expect(historyPanel()).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Console command' }));
    });

    test('Escape closes the history and returns to its button; other keys leave it open', () => {
        show();
        fireEvent.click(historyButton());

        fireEvent.keyDown(document, { key: 'Tab' });
        expect(historyPanel()).not.toBeNull();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(historyPanel()).toBeNull();
        expect(document.activeElement).toBe(historyButton());
    });

    test('a press outside closes the history, one inside does not', () => {
        show();
        fireEvent.click(historyButton());

        fireEvent.mouseDown(historyPanel()!);
        expect(historyPanel()).not.toBeNull();
        fireEvent.mouseDown(document.body);
        expect(historyPanel()).toBeNull();
    });

    test('an empty history explains what will appear there', () => {
        show({ history: [] });
        fireEvent.click(historyButton());

        expect(historyPanel()?.textContent).toBe('No history yetCommands you send appear here.');
    });

    test('names its state: loading, failed or ready', () => {
        const loading = show({}, { loading: true });
        expect(loading.dataset.plasmaTerminalState).toBe('loading');
        expect(loading.querySelector('.plasma-terminal-surface')?.getAttribute('aria-busy')).toBe('true');

        expect(show({}, { failed: true, loading: true }).dataset.plasmaTerminalState).toBe('failed');
        expect(show().dataset.plasmaTerminalState).toBe('ready');
    });

    test('a disconnected console refuses commands', () => {
        show({ disabled: true });

        expect((screen.getByRole('textbox', { name: 'Console command' }) as HTMLInputElement).disabled).toBe(true);
        expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
    });

    test('draws the configured prompt, font size and prelude; a blank prompt is a plain $', () => {
        settings({
            console_prompt: 'root@host~',
            console_font_size: 18,
            console_prelude: 'say hi',
            console_prelude_color: '#00ff00',
        });
        let terminal = show();
        const input = screen.getByRole('textbox', { name: 'Console command' });
        expect(terminal.textContent).toContain('root@host~');
        expect(input.style.fontSize).toBe('18px');
        expect(screen.getByText('say hi').style.color).toBe('rgb(0, 255, 0)');

        show({ value: 'stop' });
        expect(screen.queryByText('say hi')).toBeNull();

        settings({ console_prompt: '  ', console_prelude: ' ' });
        terminal = show();
        expect(terminal.querySelector('form span[title]')?.textContent).toBe('$');
    });
});

describe('page.server.console', () => {
    test('renders the Stitch console header, stats, terminal, Live usage and keeps its slots', () => {
        seedResources('running');
        rendered = renderView('page.server.console', {
            themes,
            fixture: 'default',
            slots: {
                'server.console.before': ({ data }) => <span>console-before-{data.attributes.name}</span>,
                'server.console.after': ({ data }) => <span>console-after-{data.attributes.name}</span>,
            },
        });

        expect(screen.getByRole('heading', { name: 'Survival' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Console' })).not.toBeNull();
        expect(screen.getByRole('link', { name: 'Servers' }).getAttribute('href')).toBe('/');
        expect(screen.queryByRole('status')).toBeNull();
        expect(screen.queryByText('Running')).toBeNull();
        expect(screen.getByText('Up 1d 2h 3m')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Start' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Restart' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Stop' })).not.toBeNull();
        expect(screen.getByText('console-before-Survival')).not.toBeNull();
        expect(screen.getByText('console-after-Survival')).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Live usage' })).not.toBeNull();
        expect(screen.getByText('20 s window')).not.toBeNull();
        expect(screen.getByRole('textbox', { name: 'Console command' })).not.toBeNull();
        expect(screen.getByText('203.0.113.10:25565')).not.toBeNull();
        expect(rendered.container.querySelector('[data-plasma-chart-variant="live"]')).not.toBeNull();
        expect(screen.getByText('A vanilla world.')).not.toBeNull();
    });

    test('shows the installing notice and keeps the slots', () => {
        seedResources('offline');
        rendered = renderView('page.server.console', {
            themes,
            fixture: 'installing',
            slots: { 'server.console.before': () => <span>before-slot</span> },
        });

        expect(screen.getByRole('alert').textContent).toContain('Installation in progress.');
        expect(screen.getByRole('heading', { name: 'Console' })).not.toBeNull();
        expect(screen.getByText('before-slot')).not.toBeNull();
        expect(screen.queryByText('A vanilla world.')).toBeNull();
    });

    test('lets the console body fill the shell width instead of capping it at 1280px', () => {
        seedResources('running');
        rendered = renderView('page.server.console', { themes, fixture: 'default' });

        const content = rendered.container.querySelector<HTMLElement>('[data-plasma-console-page] > div');
        expect(content).not.toBeNull();
        expect(content?.className).toContain('w-full');
        expect(content?.className).toContain('flex-1');
        expect(content?.className).not.toMatch(/max-w-|mx-auto|self-center/);
        const header = rendered.container.querySelector<HTMLElement>('[data-plasma-console-page] > header');
        expect(header?.className).toContain('-mx-lg');
        expect(header?.className).toContain('sm:-mx-xl');
        expect(header?.className).toContain('sm:px-xl');
    });

    test('sizes the console column for the viewport: shrinkable grid with a floor, no viewport min-height', () => {
        seedResources('running');
        rendered = renderView('page.server.console', { themes, fixture: 'default' });

        const root = rendered.container.querySelector<HTMLElement>('[data-plasma-console-page]');
        const content = root?.querySelector<HTMLElement>(':scope > div');
        const grid = root?.querySelector<HTMLElement>('.grid.flex-1');
        const terminal = root?.querySelector<HTMLElement>('.plasma-terminal');

        expect(root?.className).toContain('flex-1');
        expect(root?.className).toContain('lg:pb-lg');
        expect(root?.className).not.toContain('100dvh');
        expect(content?.className).toContain('flex-1');
        expect(content?.className).not.toContain('min-h-0');
        expect(grid?.className).toContain('flex-1');
        expect(grid?.className).toContain('lg:min-h-[260px]');
        expect(terminal?.className).toContain('min-h-[420px]');
        expect(terminal?.className).toContain('lg:min-h-0');
    });

    test('draws the configured copyright footer after the content at the end of the console column', () => {
        setProviderConfig({ copyright_text: 'Plasma © 2026' });
        seedResources('running');
        rendered = renderView('page.server.console', {
            themes,
            fixture: 'default',
            slots: { 'server.console.after': () => <span>after-slot</span> },
        });

        const root = rendered.container.querySelector<HTMLElement>('[data-plasma-console-page]');
        const content = root?.querySelector<HTMLElement>(':scope > div');
        const footer = root?.querySelector<HTMLElement>('footer');
        expect(footer?.textContent).toBe('Plasma © 2026');
        expect(footer?.className).toContain('mt-auto');
        expect(footer?.className).toContain('border-t');
        expect(footer?.className).toContain('pt-md');
        expect(footer?.parentElement).toBe(content);
        expect(content?.lastElementChild).toBe(footer);
        const afterSlot = screen.getByText('after-slot');
        expect(afterSlot.compareDocumentPosition(footer as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    test('renders the power slots once from the console header when no shell host is present', () => {
        seedResources('running');
        rendered = renderView('page.server.console', {
            themes,
            fixture: 'default',
            slots: {
                'server.console.power.before': ({ data }) => <span>power-before-{data.attributes.name}</span>,
                'server.console.power.after': ({ data }) => <span>power-after-{data.attributes.name}</span>,
            },
        });

        expect(screen.getAllByText('power-before-Survival')).toHaveLength(1);
        expect(screen.getAllByText('power-after-Survival')).toHaveLength(1);
    });

    test('leaves the power slots to the single shell power host instead of repeating them in the header', async () => {
        seedResources('running');
        rendered = renderView('page.server.console', {
            themes: shellThemes,
            fixture: 'default',
            slots: {
                'server.console.power.before': ({ data }) => <span>power-before-{data.attributes.name}</span>,
                'server.console.power.after': ({ data }) => <span>power-after-{data.attributes.name}</span>,
            },
        });

        await waitFor(() => expect(screen.getAllByText('power-before-Survival')).toHaveLength(1));
        expect(screen.getAllByText('power-after-Survival')).toHaveLength(1);
        expect(screen.getAllByRole('group', { name: 'Power controls for Survival' })).toHaveLength(2);
    });
});

describe('where the Live usage card goes', () => {
    const show = (settings: Record<string, unknown>) => {
        window.SiteConfiguration = { theme: { settings } };
        seedResources('running');
        rendered = renderView('page.server.console', { themes, fixture: 'default' });
        const root = rendered.container;

        return {
            usage: root.querySelector('[data-plasma-usage]')?.getAttribute('data-plasma-usage') ?? null,
            graphs: root.querySelector('[data-plasma-chart-variant="live"]'),
            terminal: root.querySelector('.plasma-terminal')!,
        };
    };
    const comesFirst = (first: Element | null, second: Element) =>
        ((first?.compareDocumentPosition(second) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

    test.each([
        ['right', false],
        ['below', false],
        ['above', true],
    ])('%s of the terminal', (position, graphsFirst) => {
        const { usage, graphs, terminal } = show({ live_usage_position: position });

        expect(usage).toBe(position);
        expect(graphs).not.toBeNull();
        expect(comesFirst(graphs, terminal)).toBe(graphsFirst);
    });

    test.each([{ live_usage_position: 'terminal' }, { live_usage_position: 'right', live_usage_graphs: 'none' }])(
        '%j leaves the whole row to the terminal',
        (settings) => {
            const { usage, graphs, terminal } = show(settings);

            expect(usage).toBeNull();
            expect(graphs).toBeNull();
            expect(terminal).not.toBeNull();
        }
    );
});

describe('the page model', () => {
    // A dismissal is remembered per server, so this server is not the one of the fixtures.
    const model: ServerConsoleModel = {
        name: 'Creative',
        server: createTestServer({ name: 'Creative', uuid: '22222222-2222-4222-8222-222222222222' }),
        description: null,
        notice: 'transferring',
        features: ['server.feature.eula'],
    };
    const featureThemes = [...themes, defineTheme({ views: { 'server.feature.eula': () => <p>Accept the EULA</p> } })];

    test('draws the feature views the server asks for, and a notice that can be dismissed', () => {
        rendered = renderView('page.server.console', { themes: featureThemes, model });
        expect(screen.getByText('Accept the EULA')).not.toBeNull();
        expect(screen.getByRole('alert').textContent).toContain(
            'Transfer to another node in progress. You can manage the server again once it finishes.'
        );

        fireEvent.click(screen.getByRole('button', { name: 'Dismiss notice' }));

        expect(screen.queryByRole('alert')).toBeNull();
    });
});

test('the stats row can be switched off', () => {
    window.SiteConfiguration = { theme: { settings: { stat_tiles: false } } };
    rendered = renderView('server.stats', { themes, fixture: 'running' });

    expect(rendered.container.querySelector('[data-plasma-stats]')).toBeNull();
});
