import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { Button } from '@pterodactyl/sdk';
import { preloadTheme, renderView, renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { getRawProviderConfig, setProviderConfig } from './core/configStore';
import { serverFrameSections } from './shell/serverFrame';
import theme from './theme';

const themes = [theme];

let rendered: RenderedView | undefined;

// Loads the chunks of views declared with lazyView, so renderView renders them at once.
beforeAll(() => {
    // The translations are not part of these tests: unanswered, the shell shows its keys.
    vi.stubGlobal('fetch', () => new Promise(() => undefined));

    return preloadTheme(themes);
});
afterAll(() => vi.unstubAllGlobals());
afterEach(() => rendered?.unmount());

test('frames the classic app layout', () => {
    rendered = renderView('layout.app', { themes, fixture: 'admin' });

    expect(rendered.container.querySelector('[data-plasma-theme-layout] main')).not.toBeNull();
});

test('draws buttons with the Stitch radius', () => {
    rendered = renderWithTheme(<Button>Save</Button>, { themes });

    expect(rendered.container.querySelector('button')?.className).toContain('rounded-sm');
});

test('setup stores the config of the panel and registers the screens, slots and columns of the theme', () => {
    const register = { screens: vi.fn(), slots: vi.fn(), columns: vi.fn() };
    theme.setup?.({
        config: { site_name: 'Nebula' },
        screens: { register: register.screens },
        slots: { register: register.slots },
        columns: { register: register.columns },
    } as unknown as Parameters<NonNullable<typeof theme.setup>>[0]);

    expect(getRawProviderConfig()).toEqual({ site_name: 'Nebula' });
    expect(document.documentElement.getAttribute('data-plasma-blur-ips')).toBe('true');
    expect(register.screens.mock.calls.map(([id]) => id)).toEqual(
        expect.arrayContaining(['dashboard', 'account-security', 'account-oauth'])
    );
    expect(register.slots.mock.calls.map(([name]) => name)).toEqual(['server.navigation.after']);
    expect(register.columns.mock.calls.map(([table]) => table)).toEqual(['admin.servers']);
    expect(serverFrameSections('top').map(({ id }) => id)).toEqual([
        'plasma-side-console',
        'plasma-announcements-strip',
        'plasma-power-dock',
    ]);
    setProviderConfig({});
});
