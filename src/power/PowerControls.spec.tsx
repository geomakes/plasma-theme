import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
    createTestServer,
    preloadTheme,
    renderView,
    renderWithTheme,
    type RenderedView,
} from '@pterodactyl/sdk/testing';
import { defineTheme } from '@pterodactyl/sdk/theme';
import type { ServerPowerModel } from '@pterodactyl/sdk/theme';
import { resetTestLocale } from '../overview/testI18n';
import { powerViews } from './index';
import PowerControls from './PowerControls';
import { PowerPresentationProvider } from './powerPresentation';

declare global {
    interface Window {
        SiteConfiguration?: { theme?: { settings?: Record<string, unknown> } };
    }
}

vi.mock('../i18n', async () => {
    const { useTestT } = await import('../overview/testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const themes = [defineTheme({ views: powerViews })];
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    delete window.SiteConfiguration;
    resetTestLocale();
});

const noop = () => undefined;

function powerModel(overrides: Partial<ServerPowerModel> = {}): ServerPowerModel {
    return {
        state: 'running',
        connected: true,
        permissions: { start: true, stop: true, restart: true },
        enabled: { start: false, stop: true, restart: true, kill: true },
        killable: false,
        actions: { start: noop, stop: noop, restart: noop, kill: noop },
        server: createTestServer({ name: 'Survival' }),
        ...overrides,
    };
}

describe('server.power', () => {
    test.each([
        ['sidebar', 'icons', false],
        ['dock', 'icons', false],
        ['dock_labels', 'labels', true],
        ['topbar', 'labels', true],
    ] as const)('power_dock=%s renders mode %s (labels: %s)', (mode, layout, labels) => {
        window.SiteConfiguration = { theme: { settings: { power_dock: mode } } };
        rendered = renderView('server.power', { themes, fixture: 'running' });
        const root = rendered.container.querySelector<HTMLElement>('.plasma-power');
        if (root === null) throw new Error('No power controls');
        expect(root.getAttribute('data-plasma-power-mode')).toBe(mode);
        expect(root.getAttribute('data-plasma-power-layout')).toBe(layout);

        const restart = within(root).getByRole('button', { name: 'Restart' });
        expect(restart.textContent?.trim() ?? '').toBe(labels ? 'Restart' : '');
        expect(within(root).getByRole('button', { name: 'Stop' })).not.toBeNull();
    });

    test('keeps both power slots with the server data', () => {
        rendered = renderView('server.power', {
            themes,
            fixture: 'running',
            slots: {
                'server.console.power.before': ({ data }) => <span>power-before-{data.attributes.name}</span>,
                'server.console.power.after': ({ data }) => <span>power-after-{data.attributes.name}</span>,
            },
        });

        expect(screen.getByText('power-before-Survival')).not.toBeNull();
        expect(screen.getByText('power-after-Survival')).not.toBeNull();
    });

    test('offline disables Stop and Restart and enables Start; no permission renders no buttons', () => {
        rendered = renderView('server.power', {
            themes,
            model: powerModel({ state: 'offline', enabled: { start: true, stop: false, restart: false, kill: false } }),
        });
        expect((screen.getByRole('button', { name: 'Start' }) as HTMLButtonElement).disabled).toBe(false);
        expect((screen.getByRole('button', { name: 'Stop' }) as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByRole('button', { name: 'Restart' }) as HTMLButtonElement).disabled).toBe(true);

        rendered = renderView('server.power', {
            themes,
            model: powerModel({ permissions: { start: false, stop: false, restart: false } }),
        });
        expect(screen.queryByRole('button')).toBeNull();
    });

    test('a stopping server turns Stop into Kill and asks before sending kill', async () => {
        const kill = vi.fn();
        const stop = vi.fn();
        rendered = renderView('server.power', {
            themes,
            model: powerModel({
                state: 'stopping',
                killable: true,
                enabled: { start: false, stop: true, restart: true, kill: true },
                actions: { start: noop, stop, restart: noop, kill },
            }),
        });

        expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Kill' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Force stop Survival?')).not.toBeNull();
        expect(kill).not.toHaveBeenCalled();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Kill server' }));
        expect(kill).toHaveBeenCalledTimes(1);
        expect(stop).not.toHaveBeenCalled();
    });
});

describe('what the buttons do', () => {
    test('each button sends its own action, and only that one', () => {
        const actions = { start: vi.fn(), stop: vi.fn(), restart: vi.fn(), kill: vi.fn() };
        const enabled = { start: true, stop: true, restart: true, kill: true };
        rendered = renderView('server.power', { themes, model: powerModel({ actions, enabled }) });
        const calls = () => Object.values(actions).map((action) => action.mock.calls.length);

        fireEvent.click(screen.getByRole('button', { name: 'Start' }));
        expect(calls()).toEqual([1, 0, 0, 0]);
        fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
        expect(calls()).toEqual([1, 1, 0, 0]);
        fireEvent.click(screen.getByRole('button', { name: 'Restart' }));
        expect(calls()).toEqual([1, 1, 1, 0]);
    });

    test('cancelling the kill question leaves the server alone', async () => {
        const kill = vi.fn();
        const actions = { start: noop, stop: noop, restart: noop, kill };
        rendered = renderView('server.power', { themes, model: powerModel({ killable: true, actions }) });
        fireEvent.click(screen.getByRole('button', { name: 'Kill' }));

        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(kill).not.toHaveBeenCalled();
    });

    test.each(['dashboard', 'console'] as const)('the %s header labels its buttons, also Kill', (presentation) => {
        rendered = renderWithTheme(
            <PowerPresentationProvider value={presentation} slots={false}>
                <PowerControls model={powerModel({ killable: true })} Default={() => null} />
            </PowerPresentationProvider>,
            { themes }
        );

        expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Start', 'Restart', 'Kill']);
        expect(screen.getByRole('button', { name: 'Kill' }).className).toContain('bg-light-error');
    });
});
