import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parseThemeSettings } from './themeSettings';
import { FONT_OPTIONS } from './fonts';

describe('parseThemeSettings', () => {
    test('fills a partial settings object with the manifest defaults', () => {
        const settings = parseThemeSettings({ login_page: 'split_card', border_radius: 30 });

        expect(settings.login_page).toBe('split_card');
        expect(settings.border_radius).toBe(24);
        expect(settings.font_family).toBe('plus-jakarta-sans');
        expect(settings.dark_primary).toBe('#dc2626');
        expect(settings.logo_dark).toBeNull();
    });

    test('rejects values outside the manifest options', () => {
        const settings = parseThemeSettings({
            sidebar_item_style: 'neon',
            dark_primary: 'red; background:url(x)',
            light_primary: 'oklch(0.5 0.1 180)',
        });

        expect(settings.sidebar_item_style).toBe('default');
        expect(settings.dark_primary).toBe('#dc2626');
        expect(settings.light_primary).toBe('oklch(0.5 0.1 180)');
    });
});

describe('number settings', () => {
    test.each([
        ['border_radius', -3, 0],
        ['border_radius', 11.6, 12],
        ['border_radius', '8', 12],
        ['console_font_size', 4, 10],
        ['console_font_size', 40, 20],
        ['console_font_size', Number.NaN, 13],
        ['auth_overlay_darkness', 99, 90],
        ['auth_overlay_darkness', -1, 0],
        ['auth_overlay_darkness', null, 55],
        ['home_overlay_darkness', 99, 90],
        ['home_overlay_darkness', -1, 0],
        ['home_overlay_darkness', undefined, 35],
    ] as const)('%s = %s reads as %s', (key, value, expected) => {
        expect(parseThemeSettings({ [key]: value })[key]).toBe(expected);
    });

    test('settings that are not an object read as the defaults', () => {
        expect(parseThemeSettings(null)).toEqual(parseThemeSettings({}));
        expect(parseThemeSettings('x').stat_tiles).toBe(true);
    });
});

describe('fonts', () => {
    const manifest: unknown = JSON.parse(readFileSync('extension.json', 'utf8'));
    const tokens = readFileSync('src/styles/tokens.css', 'utf8');

    test('maps exactly the 14 manifest options', () => {
        const options = JSON.stringify(manifest).match(/"font_family":\{[^}]*"options":\{([^}]*)\}/)?.[1] ?? '';
        const ids = [...options.matchAll(/"([a-z-]+)":/g)].map((match) => match[1]);

        expect(ids).toHaveLength(14);
        expect(FONT_OPTIONS.map((option) => option.id)).toEqual(ids);
    });

    test('every option has a data-plasma-font rule with the same stack as fonts.ts', () => {
        // The formatter decides the line breaks; only the rule itself matters.
        const rules = tokens.replace(/\s+/g, ' ');
        for (const option of FONT_OPTIONS) {
            expect(rules).toContain(`[data-plasma-font='${option.id}'] { --font-body: ${option.stack}; }`);
        }
    });
});
