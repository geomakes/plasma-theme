import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { preloadTheme, renderView, renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme, type ServerGraphsModel } from '@pterodactyl/sdk/theme';
import { overviewViews } from './index';
import ServerCharts from './ServerCharts';
import { ServerPresentationProvider } from './serverPresentation';
import { resetTestLocale, setTestLocale } from './testI18n';

declare global {
    interface Window {
        SiteConfiguration?: { theme?: { settings?: Record<string, unknown> } };
    }
}

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const themes = [defineTheme({ views: overviewViews })];
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    delete window.SiteConfiguration;
    resetTestLocale();
});

describe('server.graphs', () => {
    test('draws three labelled chart cards with legends and text summaries', () => {
        rendered = renderView('server.graphs', { themes, fixture: 'running' });

        expect(screen.getByRole('heading', { name: 'CPU load' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Memory' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Network' })).not.toBeNull();
        expect(screen.getByText('Inbound')).not.toBeNull();
        expect(screen.getByText('Outbound')).not.toBeNull();
        expect(screen.getByText(/CPU load over the last 20 seconds/)).not.toBeNull();
        expect(screen.getByText(/Memory use over the last 20 seconds/)).not.toBeNull();
        expect(rendered.container.querySelectorAll('.plasma-chart-card')).toHaveLength(3);
    });

    test('keeps the chart frames for the offline fixture', () => {
        rendered = renderView('server.graphs', { themes, fixture: 'offline' });

        expect(rendered.container.querySelectorAll('.plasma-chart-card')).toHaveLength(3);
        expect(screen.getByRole('heading', { name: 'CPU load' })).not.toBeNull();
    });

    test('draws the Spanish chart copy from the es dictionary', () => {
        setTestLocale('es');
        rendered = renderView('server.graphs', { themes, fixture: 'running' });

        expect(screen.getByRole('heading', { name: 'Carga de CPU' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Memoria' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Red' })).not.toBeNull();
        expect(screen.getByText(/Carga de CPU durante los últimos 20 segundos/)).not.toBeNull();
    });
});

function graphs(overrides: Partial<ServerGraphsModel> = {}): ServerGraphsModel {
    return {
        live: true,
        windowMs: 20_000,
        cpu: {
            limit: 200,
            points: [
                { t: 0, value: 0 },
                { t: 5, value: 100 },
                { t: 20, value: 200 },
            ],
        },
        memory: { limit: 1024, points: [{ t: 0, value: 512 }] },
        network: {
            points: [
                { t: 0, rx: 0, tx: 1024 },
                { t: 10, rx: 2048, tx: 1024 },
            ],
        },
        ...overrides,
    };
}

const NO_POINTS = {
    cpu: { limit: 0, points: [] },
    memory: { limit: 0, points: [] },
    network: { points: [] },
};

function draw(model: ServerGraphsModel, presentation: 'dashboard' | 'console'): HTMLElement {
    rendered = renderWithTheme(
        <ServerPresentationProvider value={presentation}>
            <ServerCharts model={model} Default={() => null} />
        </ServerPresentationProvider>,
        { themes }
    );

    return rendered.container;
}

/** The drawn lines (not the filled areas) of a part of the page. */
const linesOf = (root: Element | null) =>
    [...(root?.querySelectorAll('path[fill="none"][stroke="currentColor"]') ?? [])]
        .filter((path) => path.hasAttribute('vector-effect'))
        .map((path) => path.getAttribute('d'));
const card = (root: HTMLElement, chart: string) => root.querySelector<HTMLElement>(`[data-plasma-chart="${chart}"]`);

describe('dashboard charts', () => {
    test('plots each sample at its time and at its share of the limit', () => {
        const cpu = card(draw(graphs(), 'dashboard'), 'cpu');

        expect(linesOf(cpu)).toEqual(['M0.00 84.00 L75.00 45.00 L300.00 6.00']);
        expect(cpu?.querySelector('path[fill^="url("]')?.getAttribute('d')).toBe(
            'M0.00 84.00 L75.00 45.00 L300.00 6.00 L300.00 90 L0.00 90 Z'
        );
        expect(cpu?.textContent).toContain('200.00%');
        expect(cpu?.textContent).toContain('Limit 200%.');
    });

    test('a single sample is a dot in the middle, because a line needs two', () => {
        const memory = card(draw(graphs(), 'dashboard'), 'memory');

        expect(linesOf(memory)).toEqual([]);
        const dot = memory?.querySelector('circle');
        expect([dot?.getAttribute('cx'), dot?.getAttribute('cy')]).toEqual(['150.00', '45.00']);
        expect(memory?.textContent).toContain('512 MiB');
        expect(memory?.textContent).toContain('Limit 1024 MiB.');
    });

    test('both directions of the network share one scale, 10% above the busiest sample', () => {
        const network = card(draw(graphs(), 'dashboard'), 'network');

        expect(linesOf(network)).toEqual(['M0.00 84.00 L300.00 13.09', 'M0.00 48.55 L300.00 48.55']);
        expect(network?.textContent).toContain('Inbound2 KiB');
        expect(network?.textContent).toContain('Outbound1 KiB');
    });

    test('without a limit the line is scaled to the highest sample and the summary says so', () => {
        const points = [
            { t: 0, value: 110 },
            { t: 10, value: 0 },
        ];
        const root = draw(graphs({ cpu: { limit: 0, points }, memory: { limit: 0, points } }), 'dashboard');

        expect(linesOf(card(root, 'cpu'))).toEqual(['M0.00 13.09 L300.00 84.00']);
        expect(card(root, 'cpu')?.textContent).toContain('No CPU limit.');
        expect(card(root, 'memory')?.textContent).toContain('No memory limit.');
    });

    test('an idle unlimited server is a flat line at the bottom', () => {
        const points = [
            { t: 0, value: 0 },
            { t: 10, value: 0 },
        ];
        const root = draw(graphs({ cpu: { limit: 0, points } }), 'dashboard');

        expect(linesOf(card(root, 'cpu'))).toEqual(['M0.00 84.00 L300.00 84.00']);
    });

    test('samples outside the scale stay inside the chart', () => {
        const points = [
            { t: 0, value: -50 },
            { t: 10, value: 500 },
        ];
        const root = draw(graphs({ cpu: { limit: 100, points } }), 'dashboard');

        expect(linesOf(card(root, 'cpu'))).toEqual(['M0.00 84.00 L300.00 6.00']);
    });

    test('a sample too large to scale still draws a chart', () => {
        const points = [
            { t: 0, value: 0 },
            { t: 10, value: Number.MAX_VALUE },
        ];
        const root = draw(graphs({ cpu: { limit: 0, points } }), 'dashboard');

        expect(linesOf(card(root, 'cpu'))).toEqual(['M0.00 84.00 L300.00 6.00']);
    });

    test('missing samples are skipped, and the shown value is the last one that exists', () => {
        const root = draw(
            graphs({
                cpu: {
                    limit: 100,
                    points: [
                        { t: 0, value: null },
                        { t: 10, value: 50 },
                        { t: 20, value: 100 },
                        { t: 30, value: Number.NaN },
                    ],
                } as ServerGraphsModel['cpu'],
                network: {
                    points: [
                        { t: 0, rx: 100, tx: null },
                        { t: 10, rx: 100, tx: null },
                        { t: 20, rx: null, tx: null },
                    ],
                } as ServerGraphsModel['network'],
            }),
            'dashboard'
        );

        expect(linesOf(card(root, 'cpu'))).toEqual(['M0.00 45.00 L300.00 6.00']);
        expect(card(root, 'cpu')?.textContent).toContain('100.00%');
        expect(linesOf(card(root, 'network'))).toHaveLength(1);
        expect(card(root, 'network')?.textContent).toContain('Inbound100 Bytes');
        expect(card(root, 'network')?.textContent).toContain('Outbound—');
    });

    test('a single network sample is a dot per direction', () => {
        const root = draw(graphs({ network: { points: [{ t: 0, rx: 10, tx: 0 }] } }), 'dashboard');

        const dots = [...(card(root, 'network')?.querySelectorAll('circle') ?? [])];
        expect(dots.map((dot) => dot.getAttribute('cy'))).toEqual(['13.09', '84.00']);
    });

    test.each([
        [true, 'No data yet'],
        [false, 'Server offline — no live data'],
    ])('without samples (live: %s) every card says why: %s', (live, message) => {
        const root = draw(graphs({ live, ...NO_POINTS }), 'dashboard');

        expect(screen.getAllByText(message)).toHaveLength(3);
        expect(linesOf(root)).toEqual([]);
        expect(card(root, 'cpu')?.textContent).toContain('—');
        expect(card(root, 'memory')?.textContent).toContain('—');
    });
});

describe('Live usage card', () => {
    const rowsOf = (root: HTMLElement) =>
        [...root.querySelectorAll('[data-plasma-chart-variant="live"] > div')].map((row) => row.textContent);

    test('names its window and draws one row per graph with its current value', () => {
        const root = draw(graphs(), 'console');

        expect(screen.getByText('20 s window')).not.toBeNull();
        expect(rowsOf(root)).toEqual(['CPU load200.0%', 'Memory512 MiB', 'NetworkInbound2 KiBOutbound1 KiB']);
        expect(linesOf(root)).toHaveLength(3);
        // The compact card tints the area instead of drawing a gradient.
        expect(root.querySelector('linearGradient')).toBeNull();
        expect(root.querySelector('path[fill="currentColor"]')?.getAttribute('fill-opacity')).toBe('0.14');
    });

    test('draws only the graphs of the setting, in its order', () => {
        window.SiteConfiguration = { theme: { settings: { live_usage_graphs: 'network,cpu' } } };

        expect(rowsOf(draw(graphs(), 'console'))).toEqual(['NetworkInbound2 KiBOutbound1 KiB', 'CPU load200.0%']);
    });

    test.each([
        [true, 'No data yet'],
        [false, 'Server offline — no live data'],
    ])('without any sample (live: %s) it says why instead of drawing rows', (live, message) => {
        const root = draw(graphs({ live, ...NO_POINTS }), 'console');

        expect(screen.getByText(message)).not.toBeNull();
        expect(rowsOf(root)).toEqual([]);
    });

    test.each([
        [
            'cpu',
            { ...NO_POINTS, cpu: { limit: 0, points: [{ t: 0, value: 5 }] } },
            ['CPU load5.0%', 'Memory——', 'NetworkInbound—Outbound——'],
        ],
        [
            'memory',
            { ...NO_POINTS, memory: { limit: 0, points: [{ t: 0, value: 5 }] } },
            ['CPU load——', 'Memory5 MiB', 'NetworkInbound—Outbound——'],
        ],
        [
            'received',
            { ...NO_POINTS, network: { points: [{ t: 0, rx: 5, tx: null }] } },
            ['CPU load——', 'Memory——', 'NetworkInbound5 BytesOutbound—'],
        ],
        [
            'sent',
            { ...NO_POINTS, network: { points: [{ t: 0, rx: null, tx: 5 }] } },
            ['CPU load——', 'Memory——', 'NetworkInbound—Outbound5 Bytes'],
        ],
    ])('with only %s samples the other rows stay, marked as empty', (_only, points, rows) => {
        expect(rowsOf(draw(graphs(points as Partial<ServerGraphsModel>), 'console'))).toEqual(rows);
    });
});
