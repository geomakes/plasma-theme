import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useBrandLogo } from './brandLogo';
import { applySavedThemeSettings, resetThemeOverlay } from './themeOverlay';

const page = vi.hoisted(() => ({ scheme: 'dark', settings: {} as Record<string, unknown> }));

vi.mock('@pterodactyl/sdk/theme', () => ({
    useTheme: () => ({ scheme: page.scheme }),
    useThemeSettings: () => page.settings,
    notifyThemeChange: () => undefined,
}));

afterEach(() => {
    cleanup();
    resetThemeOverlay();
    page.scheme = 'dark';
    page.settings = {};
});

const logo = (panelLogo: string | null) => renderHook(() => useBrandLogo(panelLogo)).result.current.url;

test('no upload means the default mark', () => {
    expect(logo(null)).toBeNull();
    expect(logo(' ')).toBeNull();
});

test('the light logo is used only in the light scheme', () => {
    page.settings = { logo_light: '/light.svg' };
    expect(logo('/dark.svg')).toBe('/dark.svg');
    page.scheme = 'light';
    expect(logo('/dark.svg')).toBe('/light.svg');
});

test('a light logo saved or removed after the page loaded counts', () => {
    page.scheme = 'light';
    page.settings = { logo_light: '/old.svg' };
    applySavedThemeSettings({ logo_light: '/new.svg' });
    expect(logo(null)).toBe('/new.svg');
    applySavedThemeSettings({ logo_light: null });
    expect(logo('/dark.svg')).toBe('/dark.svg');
});

test('one uploaded logo serves both schemes, whichever it is', () => {
    page.settings = { logo_light: '/light.svg' };
    expect(logo(null)).toBe('/light.svg');
    page.settings = {};
    page.scheme = 'light';
    expect(logo('/dark.svg')).toBe('/dark.svg');
});

test('a file that is gone gives way to the other logo and then to the mark, until a new one arrives', () => {
    page.settings = { logo_light: '/light.svg' };
    const { result, rerender } = renderHook(({ dark }) => useBrandLogo(dark), { initialProps: { dark: '/dark.svg' } });
    act(() => result.current.onError());
    expect(result.current.url).toBe('/light.svg');

    page.settings = {};
    rerender({ dark: '/dark.svg' });
    expect(result.current.url).toBeNull();
    rerender({ dark: '/new.svg' });
    expect(result.current.url).toBe('/new.svg');
});
