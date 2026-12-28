import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
    DEFAULT_THEME_FORM,
    EDITOR_TABS,
    FONT_OPTIONS_UI,
    LOGIN_PAGE_OPTIONS,
    LOGIN_PANEL_OPTIONS,
    PALETTE_PRESETS,
    POWER_DOCK_OPTIONS,
    PROVIDER_COPY,
    SEARCH_COPY,
    SEARCH_INDEX,
    SERVER_CARD_OPTIONS,
    SIDEBAR_ITEM_OPTIONS,
    STAT_CARD_OPTIONS,
    TAB_PROVIDER_KEYS,
    fieldElementId,
    isProviderFormKey,
    isProviderNumber,
    isThemeKey,
    presetColours,
    presetIsActive,
    searchSettings,
    tabLabel,
    type TabId,
} from './editorModel';

/* The editor's data has to agree with the manifest the Panel reads, and search has to find it. */

interface ManifestSetting {
    readonly type: string;
    readonly default?: unknown;
    readonly options?: Readonly<Record<string, string>>;
}

const manifest = JSON.parse(readFileSync('extension.json', 'utf8')) as {
    readonly theme: { readonly settings: Readonly<Record<string, ManifestSetting>> };
};
const settings = manifest.theme.settings;

describe('agreement with extension.json', () => {
    test('the theme form has exactly the manifest settings, with their defaults', () => {
        const defaults = Object.fromEntries(
            Object.entries(settings).map(([key, setting]) => [
                key,
                setting.type === 'image' ? null : (setting.default ?? null),
            ])
        );

        expect(DEFAULT_THEME_FORM).toEqual(defaults);
    });

    test.each([
        ['font_family', FONT_OPTIONS_UI],
        ['server_card', SERVER_CARD_OPTIONS],
        ['power_dock', POWER_DOCK_OPTIONS],
        ['stat_card', STAT_CARD_OPTIONS],
        ['sidebar_item_style', SIDEBAR_ITEM_OPTIONS],
        ['login_page', LOGIN_PAGE_OPTIONS],
        ['login_panel_bg_type', LOGIN_PANEL_OPTIONS],
    ] as const)('%s offers the options the manifest declares', (key, options) => {
        expect(options.map((option) => option.value).sort()).toEqual(Object.keys(settings[key]?.options ?? {}).sort());
    });
});

describe('tabs and keys', () => {
    test('every tab has its own label, and an unknown tab keeps its id', () => {
        expect(tabLabel('oauth')).toBe('OAuth');
        expect(new Set(EDITOR_TABS.map((tab) => tab.label)).size).toBe(EDITOR_TABS.length);
        expect(tabLabel('later' as TabId)).toBe('later');
    });

    test('key guards separate provider, theme and unknown settings', () => {
        expect(isProviderFormKey('site_name')).toBe(true);
        expect(isProviderFormKey('billing_api_key')).toBe(false);
        expect(isProviderFormKey('dark_primary')).toBe(false);
        expect(isThemeKey('dark_primary')).toBe(true);
        expect(isThemeKey('site_name')).toBe(false);
        expect(isProviderNumber('side_console_width')).toBe(true);
        expect(isProviderNumber('site_name')).toBe(false);
    });

    test('every setting a tab resets is a known provider setting, listed once', () => {
        for (const keys of Object.values(TAB_PROVIDER_KEYS)) {
            expect(new Set(keys).size).toBe(keys.length);
            for (const key of keys) expect(PROVIDER_COPY).toHaveProperty(key);
        }
    });

    test('a field id names its setting', () => {
        expect(fieldElementId('site_name')).toBe('plasma-editor-field-site_name');
    });
});

describe('colour presets', () => {
    const preset = (id: string) => {
        const found = PALETTE_PRESETS.find((candidate) => candidate.id === id);
        if (found === undefined) throw new Error(`No ${id} preset`);

        return found;
    };

    test('a preset writes the 16 colours into their own settings', () => {
        expect(presetColours(preset('dracula'))).toEqual({
            dark_primary: '#bd93f9',
            dark_secondary: '#8be9fd',
            dark_neutral: '#44475a',
            dark_base: '#f8f8f2',
            dark_muted: '#a8aec7',
            dark_inverted: '#1e1f29',
            dark_background: '#1e1f29',
            dark_background_secondary: '#282a36',
            light_primary: '#644ac9',
            light_secondary: '#036a96',
            light_neutral: '#e2dcc8',
            light_base: '#1f1f1f',
            light_muted: '#5e5946',
            light_inverted: '#ffffff',
            light_background: '#fffbeb',
            light_background_secondary: '#ffffff',
        });
    });

    test('every colour of every preset is a six digit hex value', () => {
        for (const candidate of PALETTE_PRESETS) {
            for (const [key, colour] of Object.entries(presetColours(candidate))) {
                expect(colour, `${candidate.id} ${key}`).toMatch(/^#[0-9a-f]{6}$/);
            }
        }
    });

    test('only the applied preset is active, whatever the letter case', () => {
        expect(PALETTE_PRESETS.filter((candidate) => presetIsActive(DEFAULT_THEME_FORM, candidate))).toEqual([
            preset('default'),
        ]);

        const forest = Object.fromEntries(
            Object.entries(presetColours(preset('forest'))).map(([key, colour]) => [key, colour.toUpperCase()])
        );
        expect(presetIsActive({ ...DEFAULT_THEME_FORM, ...forest }, preset('forest'))).toBe(true);
    });

    test.each(['dark_background', 'light_background_secondary'] as const)(
        'changing %s alone deactivates the preset',
        (key) => {
            expect(presetIsActive({ ...DEFAULT_THEME_FORM, [key]: '#123456' }, preset('default'))).toBe(false);
        }
    );
});

describe('settings search', () => {
    const keysFor = (term: string) => searchSettings(term).map((result) => result.key);

    test.each(['', '   '])('a blank term (%j) finds nothing', (term) => {
        expect(searchSettings(term)).toEqual([]);
    });

    test('a result carries where the setting lives and its copy', () => {
        expect(searchSettings('site name')).toContainEqual({
            id: 'general:Branding:site_name',
            key: 'site_name',
            tab: 'general',
            section: 'Branding',
            tabTitle: 'General',
            label: SEARCH_COPY.site_name.label,
            help: SEARCH_COPY.site_name.help,
        });
    });

    test('every word has to match, in any order and letter case', () => {
        expect(keysFor('KEY captcha')).toEqual(expect.arrayContaining(['captcha_site_key', 'captcha_secret_key']));
        expect(keysFor('captcha width')).toEqual([]);
    });

    test('settings are found by key, section and tab name too', () => {
        expect(keysFor('side_console_width')).toEqual(['side_console_width']);
        expect(keysFor('dark palette')).toHaveLength(8);
        expect(searchSettings('oauth').some((result) => result.tab === 'oauth')).toBe(true);
    });

    test('results have unique ids', () => {
        expect(new Set(SEARCH_INDEX.map((entry) => entry.id)).size).toBe(SEARCH_INDEX.length);
    });
});
