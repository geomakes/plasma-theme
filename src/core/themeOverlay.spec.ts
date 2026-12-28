import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
    DOCUMENT_TARGETS,
    applySavedThemeSettings,
    resetThemeOverlay,
    setThemeSettingsPreview,
    useThemeOverlay,
} from './themeOverlay';
import { usePlasmaSettings } from './themeSettings';

const notifyThemeChange = vi.hoisted(() => vi.fn<() => void>());

vi.mock('@pterodactyl/sdk/theme', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk/theme')>()),
    notifyThemeChange,
}));

const root = document.documentElement;

afterEach(() => {
    cleanup();
    resetThemeOverlay();
    root.removeAttribute('data-plasma-shell');
});

describe('theme overlay', () => {
    test('covers every setting of the manifest that has a token or an attribute', () => {
        const manifest = JSON.parse(readFileSync('extension.json', 'utf8')) as {
            theme: { settings: Record<string, { type: string; unit?: string; token?: string; attribute?: string }> };
        };
        const expected = Object.fromEntries(
            Object.entries(manifest.theme.settings)
                .filter(([, setting]) => setting.token !== undefined || setting.attribute !== undefined)
                .map(([key, { type, unit, token, attribute }]) => {
                    const kind = type === 'image' ? 'image' : unit;

                    return [
                        key,
                        {
                            ...(token === undefined ? {} : { token }),
                            ...(attribute === undefined ? {} : { attribute }),
                            ...(kind === undefined ? {} : { kind }),
                        },
                    ];
                })
        );

        expect(DOCUMENT_TARGETS).toEqual(expected);
    });

    test('discarding a draft shows the saved values, not the ones the page loaded with', () => {
        root.setAttribute('data-plasma-shell', 'sidebar');

        applySavedThemeSettings({ shell_style: 'rail', dark_primary: '#111111', console_font_size: 15 });
        setThemeSettingsPreview({ shell_style: 'dock', dark_primary: '#222222' });
        expect(root.getAttribute('data-plasma-shell')).toBe('dock');
        expect(root.style.getPropertyValue('--plasma-dark-primary')).toBe('#222222');

        setThemeSettingsPreview(null);
        expect(root.getAttribute('data-plasma-shell')).toBe('rail');
        expect(root.style.getPropertyValue('--plasma-dark-primary')).toBe('#111111');
        expect(root.style.getPropertyValue('--plasma-console-font-size')).toBe('15px');
    });

    test('discarding a draft with nothing saved restores what the panel rendered', () => {
        root.setAttribute('data-plasma-shell', 'sidebar');

        setThemeSettingsPreview({ shell_style: 'dock', dark_primary: '#222222' });
        setThemeSettingsPreview(null);

        expect(root.getAttribute('data-plasma-shell')).toBe('sidebar');
        expect(root.style.getPropertyValue('--plasma-dark-primary')).toBe('');
    });

    test('a draft changed several times still restores what the panel rendered', () => {
        root.setAttribute('data-plasma-shell', 'sidebar');

        setThemeSettingsPreview({ shell_style: 'dock' });
        setThemeSettingsPreview({ shell_style: 'rail' });
        setThemeSettingsPreview(null);

        expect(root.getAttribute('data-plasma-shell')).toBe('sidebar');
    });

    test('readers of computed tokens are told after the document has the new values', () => {
        const seen: string[] = [];
        notifyThemeChange.mockImplementationOnce(() => void seen.push(root.style.getPropertyValue('--radius')));

        applySavedThemeSettings({ border_radius: 6 });

        expect(seen).toEqual(['6px']);
    });

    test('an uploaded image becomes a url and a removed one is unset', () => {
        applySavedThemeSettings({ logo_dark: '/files/a"b.png' });
        expect(root.style.getPropertyValue('--brand-logo')).toBe('url("/files/a\\"b.png")');

        applySavedThemeSettings({ logo_dark: null });
        expect(root.style.getPropertyValue('--brand-logo')).toBe('initial');
    });
});

describe('what each kind of value writes on the document', () => {
    const token = (name: string) => root.style.getPropertyValue(name);

    test('numbers carry their unit and colours are written as they are', () => {
        applySavedThemeSettings({ border_radius: 0, auth_overlay_darkness: 40, light_background_secondary: '#fafafa' });

        expect(token('--radius')).toBe('0px');
        expect(token('--plasma-auth-overlay')).toBe('40%');
        expect(token('--plasma-light-background-secondary')).toBe('#fafafa');
    });

    test.each([null, undefined, ''])('a cleared token (%j) is unset rather than left to the stylesheet', (cleared) => {
        applySavedThemeSettings({ home_background_image: cleared });

        expect(token('--plasma-home-background')).toBe('initial');
    });

    test('settings nobody changed stay out of the document', () => {
        applySavedThemeSettings({ border_radius: 8 });

        expect(token('--plasma-dark-primary')).toBe('');
        expect(root.hasAttribute('data-plasma-login')).toBe(false);
    });

    test('an attribute the panel did not render disappears again with the draft', () => {
        setThemeSettingsPreview({ power_dock: 'topbar', global_keybinds: false });
        expect(root.getAttribute('data-plasma-power-dock')).toBe('topbar');
        expect(root.getAttribute('data-plasma-keybinds')).toBe('false');

        setThemeSettingsPreview(null);
        expect(root.hasAttribute('data-plasma-power-dock')).toBe(false);
        expect(root.hasAttribute('data-plasma-keybinds')).toBe(false);
    });

    test.each([null, undefined])('an attribute set to %j shows what the panel rendered', (cleared) => {
        root.setAttribute('data-plasma-stat-card', 'split');
        setThemeSettingsPreview({ stat_card: 'minimal' });
        setThemeSettingsPreview({ stat_card: cleared });

        expect(root.getAttribute('data-plasma-stat-card')).toBe('split');
        root.removeAttribute('data-plasma-stat-card');
    });
});

describe('the tab icon', () => {
    const links = () => [...document.head.querySelectorAll<HTMLLinkElement>('link')];

    beforeEach(() => {
        document.head.innerHTML =
            '<link rel="icon" type="image/svg+xml" href="/old.svg">' +
            '<link rel="shortcut icon" href="/old.ico">' +
            '<link rel="stylesheet" href="/panel.css">';
    });

    afterEach(() => {
        document.head.innerHTML = '';
    });

    test('an uploaded favicon replaces every icon link and leaves other links alone', () => {
        applySavedThemeSettings({ favicon: '/files/new.png' });

        expect(links().map((link) => link.getAttribute('href'))).toEqual([
            '/files/new.png',
            '/files/new.png',
            '/panel.css',
        ]);
        // The old type would make the browser refuse the new format.
        expect(links()[0]?.hasAttribute('type')).toBe(false);
    });

    test.each([null, '', 7])(
        'without a favicon (%j) the icon is the logo, and the Plasma one without any',
        (favicon) => {
            applySavedThemeSettings({ favicon, logo_light: '/files/light.png' });
            expect(links()[0]?.getAttribute('href')).toBe('/files/light.png');
            applySavedThemeSettings({ logo_dark: '/files/dark.png' });
            expect(links()[0]?.getAttribute('href')).toBe('/files/dark.png');

            applySavedThemeSettings({ logo_dark: null, logo_light: null });
            expect(links()[0]?.getAttribute('href')).toMatch(/^data:image\/svg\+xml|plasma-logo/);
            expect(links()[2]?.getAttribute('href')).toBe('/panel.css');
        }
    );

    test('a new logo does not take the place of a favicon the page was delivered with', () => {
        Reflect.set(window, 'SiteConfiguration', { theme: { settings: { favicon: '/files/tab.ico' } } });
        try {
            applySavedThemeSettings({ logo_dark: '/files/dark.png' });
            expect(links()[0]?.getAttribute('href')).toBe('/files/tab.ico');
        } finally {
            Reflect.deleteProperty(window, 'SiteConfiguration');
        }
    });

    test('other settings leave the icon alone', () => {
        applySavedThemeSettings({ border_radius: 4 });
        expect(links()[0]?.getAttribute('href')).toBe('/old.svg');
        expect(links()[0]?.getAttribute('type')).toBe('image/svg+xml');
    });
});

describe('useThemeOverlay', () => {
    test('is null until something changes, then the draft over the saved values', () => {
        const { result } = renderHook(() => useThemeOverlay());
        expect(result.current).toBeNull();

        act(() => applySavedThemeSettings({ dark_primary: '#111111', border_radius: 4 }));
        expect(result.current).toEqual({ dark_primary: '#111111', border_radius: 4 });

        act(() => setThemeSettingsPreview({ dark_primary: '#222222' }));
        expect(result.current).toEqual({ dark_primary: '#222222', border_radius: 4 });

        act(() => setThemeSettingsPreview('not settings'));
        expect(result.current).toEqual({ dark_primary: '#111111', border_radius: 4 });

        act(() => resetThemeOverlay());
        expect(result.current).toBeNull();
    });

    test('later saves add to the earlier ones', () => {
        const { result } = renderHook(() => useThemeOverlay());

        act(() => applySavedThemeSettings({ dark_primary: '#111111' }));
        act(() => applySavedThemeSettings({ border_radius: 4 }));

        expect(result.current).toEqual({ dark_primary: '#111111', border_radius: 4 });
    });

    test('the settings pages read take the newer values over the loaded ones', () => {
        const { result } = renderHook(() => usePlasmaSettings());
        expect(result.current.border_radius).toBe(12);

        act(() => applySavedThemeSettings({ border_radius: 4 }));

        expect(result.current.border_radius).toBe(4);
        expect(result.current.stat_card).toBe('default');
    });
});
