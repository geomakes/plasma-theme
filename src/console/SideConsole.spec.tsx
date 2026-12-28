import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import {
    createExtensionTestHost,
    createTestServer,
    preloadTheme,
    renderWithTheme,
    type ExtensionTestHost,
    type RenderedView,
} from '@pterodactyl/sdk/testing';
import { defineTheme } from '@pterodactyl/sdk/theme';
import { setProviderConfig } from '../core/configStore';
import { PanelHostContext, type PanelHost } from '../core/panelHost';
import SideConsole from './SideConsole';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('../overview/testI18n');

    return { useT: (group: string) => useTestT(group) };
});

const themes = [defineTheme({ views: { 'server.terminal': () => <p>Terminal output</p> } })];
const WIDTH_KEY = 'plasma_side_console_width';
const stored = new Map<string, string>();
let host: ExtensionTestHost | undefined;
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

beforeEach(() => {
    stored.clear();
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => stored.set(key, value),
    });
});

afterEach(() => {
    rendered?.unmount();
    host?.dispose();
    setProviderConfig({});
    vi.unstubAllGlobals();
    document.cookie = 'plasma_side_console_open=; Max-Age=0; Path=/';
});

async function show(
    config: Readonly<Record<string, unknown>> = {},
    options: { readonly path?: string; readonly attributes?: Readonly<Record<string, unknown>> } = {}
): Promise<void> {
    setProviderConfig(config);
    const base = createTestServer({ identifier: 'abc123' });
    const server = { ...base, attributes: { ...base.attributes, ...options.attributes } } as Server;
    host = createExtensionTestHost({ server, path: options.path ?? '/server/abc123/files' });
    const { Wrapper } = host;
    rendered = renderWithTheme(
        <Wrapper>
            <SideConsole data={server} />
        </Wrapper>,
        { themes }
    );
    // The router of the panel draws its page after the first render.
    await act(async () => undefined);
}

const tab = () => document.querySelector<HTMLButtonElement>('.plasma-side-console-tab')!;
const drawer = () => document.querySelector<HTMLElement>('.plasma-side-console-drawer');
const edge = () => screen.getByRole('separator', { name: 'Resize Console panel' });
const width = () => [drawer()?.style.width, edge().getAttribute('aria-valuenow')];

describe('opening and closing', () => {
    test('is a closed, unreachable drawer until its tab opens it', async () => {
        await show();
        expect(tab().getAttribute('aria-label')).toBe('Open Console');
        expect(tab().getAttribute('aria-expanded')).toBe('false');
        expect(drawer()?.hasAttribute('inert')).toBe(true);
        expect(drawer()?.getAttribute('aria-hidden')).toBe('true');

        fireEvent.click(tab());
        expect(tab().getAttribute('aria-label')).toBe('Close Console');
        expect(tab().getAttribute('aria-expanded')).toBe('true');
        expect(tab().getAttribute('aria-controls')).toBe(drawer()?.id);
        expect(drawer()?.hasAttribute('inert')).toBe(false);
        expect(drawer()?.getAttribute('aria-hidden')).toBe('false');
        expect(drawer()?.textContent).toContain('Terminal output');
        expect(document.cookie).toContain('plasma_side_console_open=1');
    });

    test('its close button closes it and the choice is remembered', async () => {
        await show({ side_console_default_open: true });
        expect(tab().getAttribute('aria-expanded')).toBe('true');

        fireEvent.click(document.querySelector('.plasma-side-console-close')!);

        expect(tab().getAttribute('aria-expanded')).toBe('false');
        expect(document.cookie).toContain('plasma_side_console_open=0');
    });

    test('Escape closes it; other keys, and Escape while closed, do nothing', async () => {
        await show({ side_console_default_open: true });

        fireEvent.keyDown(document, { key: 'Enter' });
        expect(tab().getAttribute('aria-expanded')).toBe('true');
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(tab().getAttribute('aria-expanded')).toBe('false');
        expect(document.cookie).toContain('plasma_side_console_open=0');

        document.cookie = 'plasma_side_console_open=; Max-Age=0; Path=/';
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(document.cookie).not.toContain('plasma_side_console_open');
    });

    test.each([
        ['1', false, 'true'],
        ['0', true, 'false'],
    ])('the choice of the visitor (%s) wins over the default (%s)', async (cookie, byDefault, expanded) => {
        document.cookie = `plasma_side_console_open=${cookie}; Path=/`;
        await show({ side_console_default_open: byDefault });

        expect(tab().getAttribute('aria-expanded')).toBe(expanded);
    });
});

describe('where it shows', () => {
    test('nowhere while the setting is off', async () => {
        await show({ side_console_enabled: false });

        expect(drawer()).toBeNull();
    });

    test('not on the console page itself, unless the setting says so', async () => {
        await show({}, { path: '/server/abc123' });
        expect(drawer()).toBeNull();
        rendered?.unmount();
        host?.dispose();

        await show({ side_console_hide_on_console: false }, { path: '/server/abc123' });
        expect(drawer()).not.toBeNull();
    });

    test('takes its name and its edge from the settings', async () => {
        await show({ side_console_label: 'Logs', side_console_position: 'left' });

        expect(tab().textContent).toBe('Logs');
        expect(tab().getAttribute('aria-label')).toBe('Open Logs');
        expect(document.querySelector('.plasma-side-console')?.getAttribute('data-plasma-edge')).toBe('left');
    });
});

describe('resizing', () => {
    const open = { side_console_default_open: true, side_console_width: 400 };

    test('starts at the configured width, or at the one this visitor chose before', async () => {
        await show(open);
        expect(width()).toEqual(['400px', '400']);
        rendered?.unmount();
        host?.dispose();

        stored.set(WIDTH_KEY, '512');
        await show(open);
        expect(width()).toEqual(['512px', '512']);
    });

    test.each([
        ['right', 'ArrowLeft', '416'],
        ['right', 'ArrowRight', '384'],
        ['left', 'ArrowLeft', '384'],
        ['left', 'ArrowRight', '416'],
        ['right', 'Home', '280'],
        ['right', 'End', '720'],
    ])('on the %s edge, %s sets %s px and stores it', async (position, key, expected) => {
        await show({ ...open, side_console_position: position });

        const unhandled = fireEvent.keyDown(edge(), { key });

        expect(unhandled).toBe(false);
        expect(width()).toEqual([`${expected}px`, expected]);
        expect(stored.get(WIDTH_KEY)).toBe(expected);
    });

    test('other keys keep the width and their own meaning', async () => {
        await show(open);

        expect(fireEvent.keyDown(edge(), { key: 'Tab' })).toBe(true);
        expect(width()).toEqual(['400px', '400']);
        expect(stored.has(WIDTH_KEY)).toBe(false);
    });

    test.each([
        ['right', 450, '450'],
        ['left', 550, '450'],
        ['right', 5000, '280'],
        ['right', -5000, '720'],
    ])('dragging the %s edge from 500 to %i gives %s px, stored on release', async (position, to, expected) => {
        await show({ ...open, side_console_position: position });

        fireEvent.pointerDown(edge(), { button: 0, clientX: 500 });
        fireEvent.pointerMove(window, { clientX: to });
        expect(width()).toEqual([`${expected}px`, expected]);
        expect(stored.has(WIDTH_KEY)).toBe(false);

        fireEvent.pointerUp(window);
        expect(stored.get(WIDTH_KEY)).toBe(expected);
        fireEvent.pointerMove(window, { clientX: 490 });
        expect(width()).toEqual([`${expected}px`, expected]);
    });

    test('a cancelled drag ends too, and only the main button starts one', async () => {
        await show(open);
        fireEvent.pointerDown(edge(), { button: 2, clientX: 500 });
        fireEvent.pointerMove(window, { clientX: 450 });
        expect(width()).toEqual(['400px', '400']);

        fireEvent.pointerDown(edge(), { button: 0, clientX: 500 });
        fireEvent.pointerMove(window, { clientX: 490 });
        fireEvent.pointerCancel(window);
        fireEvent.pointerMove(window, { clientX: 300 });
        expect(width()).toEqual(['410px', '410']);
    });

    test('leaving the page in the middle of a drag stops following the pointer', async () => {
        await show(open);
        fireEvent.pointerDown(edge(), { button: 0, clientX: 500 });
        rendered?.unmount();
        rendered = undefined;

        fireEvent.pointerUp(window);

        expect(stored.has(WIDTH_KEY)).toBe(false);
    });
});

describe('a server that cannot be controlled', () => {
    test.each([
        [{ status: 'installing' }, 'Installation in progress. You can manage the server once it finishes.'],
        [{ status: 'suspended' }, 'This server is suspended. Contact your provider to reactivate it.'],
        [
            { is_node_under_maintenance: true },
            'Maintenance in progress on this node. You can manage the server again once it finishes.',
        ],
        [
            { is_transferring: true },
            'Transfer to another node in progress. You can manage the server again once it finishes.',
        ],
        [
            { status: 'restoring_backup' },
            'Backup restore in progress. You can manage the server again once it finishes.',
        ],
    ])('%j says why instead of drawing the terminal', async (attributes, message) => {
        await show({ side_console_default_open: true }, { attributes });

        expect(screen.getByRole('alert').textContent).toBe(message);
        expect(screen.queryByText('Terminal output')).toBeNull();
    });
});

test('the preview of the Theme Editor follows the settings, not what this administrator chose before', async () => {
    document.cookie = 'plasma_side_console_open=0; Path=/';
    stored.set(WIDTH_KEY, '600');
    setProviderConfig({ side_console_default_open: true, side_console_width: 400 });
    const server = createTestServer({ identifier: 'abc123' });
    host = createExtensionTestHost({ server });
    const { Wrapper } = host;
    const preview = { window, pathname: '/server/abc123/files', views: {} } as unknown as PanelHost;
    rendered = renderWithTheme(
        <Wrapper>
            <PanelHostContext value={preview}>
                <SideConsole data={server} />
            </PanelHostContext>
        </Wrapper>,
        { themes }
    );
    await act(async () => undefined);

    expect(tab().getAttribute('aria-expanded')).toBe('true');
    expect(width()).toEqual(['400px', '400']);
});
