import { describe, expect, test } from 'vitest';
import {
    DEFAULT_THEME_FORM,
    PROVIDER_DEFAULTS,
    PROVIDER_FORM_KEYS,
    SECRET_KEYS,
    SECRET_MASK,
    THEME_IMAGE_KEYS,
    THEME_KEYS,
    isProviderNumber,
    isThemeImageKey,
} from './editorModel';
import type { ProviderSettingData, ThemeSettingData } from './editorApi';
import {
    emptySecretForm,
    isSecretKey,
    providerFormFromSettings,
    providerPayloadFromForm,
    sameSnapshot,
    secretConfiguredFromSettings,
    secretPayloadFromForm,
    themeFormFromSettings,
    themePayloadFromForm,
} from './editorState';

/*
 * The editor's form <-> payload conversions. They are the boundary the Theme Editor depends on:
 * a wrong type here silently corrupts the saved settings (or drops a toggle). The fixtures mirror
 * the shapes the Panel's settings endpoints return.
 */

const providerSetting = (input: string, value: unknown): ProviderSettingData => ({ input, field: 'text', value });
const themeSetting = (key: string, type: string, value: unknown, fallback: unknown): ThemeSettingData => ({
    key,
    type,
    label: key,
    default: fallback,
    value,
});

describe('secret bookkeeping', () => {
    test('the empty secret form has exactly the four secret fields, all blank', () => {
        const form = emptySecretForm();

        expect(Object.keys(form).sort()).toEqual([...SECRET_KEYS].sort());
        expect(Object.values(form)).toEqual(['', '', '', '']);
    });

    test('isSecretKey recognises the four secrets and nothing else', () => {
        for (const key of SECRET_KEYS) expect(isSecretKey(key)).toBe(true);
        for (const key of ['site_name', 'billing_enabled', 'billing_api_key ', 'password', '']) {
            expect(isSecretKey(key)).toBe(false);
        }
    });

    test('only a masked secret value marks the field as configured', () => {
        const configured = secretConfiguredFromSettings([
            providerSetting('billing_api_key', SECRET_MASK),
            providerSetting('billing_api_identifier', 'identifier-value'),
            providerSetting('billing_api_secret', ''),
            providerSetting('captcha_secret_key', null),
            providerSetting('site_name', SECRET_MASK),
        ]);

        expect(configured).toEqual({
            billing_api_key: true,
            billing_api_identifier: false,
            billing_api_secret: false,
            captcha_secret_key: false,
        });
    });

    test('secretPayloadFromForm trims values and omits blank fields', () => {
        const payload = secretPayloadFromForm({
            billing_api_key: '  key-1  ',
            billing_api_identifier: '   ',
            billing_api_secret: '',
            captcha_secret_key: ' captcha ',
        });

        expect(payload).toEqual({ billing_api_key: 'key-1', captcha_secret_key: 'captcha' });
    });

    test('secretPayloadFromForm never emits non-secret keys', () => {
        const payload = secretPayloadFromForm({
            ...emptySecretForm(),
            billing_api_key: 'k',
        });

        expect(Object.keys(payload).every((key) => SECRET_KEYS.includes(key as never))).toBe(true);
    });
});

describe('providerFormFromSettings', () => {
    test('starts from the defaults when the endpoint returns nothing', () => {
        expect(providerFormFromSettings([])).toEqual(PROVIDER_DEFAULTS);
    });

    test('takes string values, converting numbers to text and null to an empty string', () => {
        const form = providerFormFromSettings([
            providerSetting('site_name', 'My Network'),
            providerSetting('billing_platform', 'paymenter'),
            providerSetting('ram_upgrade_threshold', 90),
            providerSetting('side_console_label', null),
            providerSetting('not_a_plasma_setting', 'ignored'),
        ]);

        expect(form.site_name).toBe('My Network');
        expect(form.billing_platform).toBe('paymenter');
        expect(form.ram_upgrade_threshold).toBe('90');
        expect(form.side_console_label).toBe('');
        expect(form).not.toHaveProperty('not_a_plasma_setting');
        expect(form).toEqual({
            ...PROVIDER_DEFAULTS,
            site_name: 'My Network',
            billing_platform: 'paymenter',
            ram_upgrade_threshold: '90',
            side_console_label: '',
        });
    });

    test('a boolean toggle is true only when the endpoint sends real true', () => {
        const form = providerFormFromSettings([
            providerSetting('show_topbar', true),
            providerSetting('show_discord_navbar', 'true'),
            providerSetting('show_email_navbar', 1),
            providerSetting('billing_enabled', false),
        ]);

        expect(form.show_topbar).toBe(true);
        expect(form.show_discord_navbar).toBe(false);
        expect(form.show_email_navbar).toBe(false);
        expect(form.billing_enabled).toBe(false);
    });
});

describe('themeFormFromSettings', () => {
    test('a returned value wins, a null value falls back to the setting default', () => {
        const form = themeFormFromSettings([
            themeSetting('dark_primary', 'colour', '#112233', '#dc2626'),
            themeSetting('light_primary', 'colour', null, '#b31919'),
        ]);

        expect(form.dark_primary).toBe('#112233');
        expect(form.light_primary).toBe('#b31919');
    });

    test('missing settings keep the manifest defaults', () => {
        expect(themeFormFromSettings([])).toEqual(DEFAULT_THEME_FORM);
    });

    test('numbers are coerced, and a non-numeric number setting falls back to the base value', () => {
        const form = themeFormFromSettings([
            themeSetting('border_radius', 'number', '8', 12),
            themeSetting('console_font_size', 'number', 'nope', 13),
            themeSetting('auth_overlay_darkness', 'number', 40, 55),
        ]);

        expect(form.border_radius).toBe(8);
        expect(form.console_font_size).toBe(DEFAULT_THEME_FORM.console_font_size);
        expect(form.auth_overlay_darkness).toBe(40);
    });

    test('toggles accept true, 1 and "1" only', () => {
        const form = themeFormFromSettings([
            themeSetting('stat_tiles', 'toggle', true, true),
            themeSetting('global_keybinds', 'toggle', '1', true),
            themeSetting('language_switcher', 'toggle', 1, false),
            themeSetting('seo_indexing', 'toggle', '0', true),
            themeSetting('allow_docker_image', 'toggle', false, true),
        ]);

        expect(form.stat_tiles).toBe(true);
        expect(form.global_keybinds).toBe(true);
        expect(form.language_switcher).toBe(true);
        expect(form.seo_indexing).toBe(false);
        expect(form.allow_docker_image).toBe(false);
    });

    test('images become the uploaded URL or null, never an empty string', () => {
        const form = themeFormFromSettings([
            themeSetting('logo_dark', 'image', 'https://cdn.example.com/logo.png', null),
            themeSetting('logo_light', 'image', '', null),
            themeSetting('favicon', 'image', 42, null),
        ]);

        expect(form.logo_dark).toBe('https://cdn.example.com/logo.png');
        expect(form.logo_light).toBeNull();
        expect(form.favicon).toBeNull();
    });

    test('a null value with a null default keeps the manifest default string', () => {
        const form = themeFormFromSettings([themeSetting('seo_meta_title', 'string', null, null)]);

        expect(form.seo_meta_title).toBe(DEFAULT_THEME_FORM.seo_meta_title);
    });

    test('text settings turn a number into text and keep the base for any other type', () => {
        const form = themeFormFromSettings([
            themeSetting('seo_meta_title', 'text', 2027, ''),
            themeSetting('console_prompt', 'text', { nested: true }, 'x'),
            themeSetting('logo_dark', 'text', [], null),
        ]);

        expect(form.seo_meta_title).toBe('2027');
        expect(form.console_prompt).toBe(DEFAULT_THEME_FORM.console_prompt);
        expect(form.logo_dark).toBe('');
    });

    test('a number with no usable value, default or base becomes 0', () => {
        const form = themeFormFromSettings([themeSetting('border_radius', 'number', 'wide', 'round')], {
            ...DEFAULT_THEME_FORM,
            border_radius: 'none',
        });

        expect(form.border_radius).toBe(0);
    });

    test('a given base replaces the manifest defaults', () => {
        const base = { ...DEFAULT_THEME_FORM, console_prompt: 'root~' };

        expect(themeFormFromSettings([themeSetting('console_prompt', 'text', null, null)], base)).toEqual(base);
    });

    test('ignores unknown theme keys', () => {
        const form = themeFormFromSettings([themeSetting('not_a_theme_setting', 'string', 'x', 'y')]);

        expect(form).not.toHaveProperty('not_a_theme_setting');
    });
});

describe('payload builders', () => {
    test('providerPayloadFromForm carries every provider field, numbers and booleans typed', () => {
        const payload = providerPayloadFromForm({ ...PROVIDER_DEFAULTS });

        expect(Object.keys(payload).sort()).toEqual([...PROVIDER_FORM_KEYS].sort());
        for (const key of PROVIDER_FORM_KEYS) {
            if (typeof PROVIDER_DEFAULTS[key] === 'boolean') expect(typeof payload[key]).toBe('boolean');
            else if (isProviderNumber(key)) expect(typeof payload[key]).toBe('number');
            else expect(typeof payload[key]).toBe('string');
        }
        expect(payload.ram_upgrade_threshold).toBe(85);
        expect(payload.side_console_width).toBe(380);
        expect(payload.stat_tiles).toBeUndefined();
        expect(payload.trash_auto_delete_hours).toBe(168);
        expect(payload.show_topbar).toBe(true);
    });

    test('providerPayloadFromForm compares booleans against true only', () => {
        const payload = providerPayloadFromForm({ ...PROVIDER_DEFAULTS, show_topbar: 'yes' as unknown as boolean });

        expect(payload.show_topbar).toBe(false);
    });

    test('themePayloadFromForm omits every image field and keeps the other theme settings typed', () => {
        const payload = themePayloadFromForm({ ...DEFAULT_THEME_FORM });
        const keys = Object.keys(payload);

        expect(keys).toHaveLength(THEME_KEYS.filter((key) => !isThemeImageKey(key)).length);
        for (const key of THEME_IMAGE_KEYS) expect(keys).not.toContain(key);
        expect(payload.border_radius).toBe(12);
        expect(payload.console_font_size).toBe(13);
        expect(payload.stat_tiles).toBe(true);
        expect(payload.seo_indexing).toBe(true);
        expect(payload.seo_meta_title).toBe('');
    });

    test('a missing text value is sent as an empty string, never as "null"', () => {
        const provider = providerPayloadFromForm({ ...PROVIDER_DEFAULTS, site_name: null as unknown as string });
        const theme = themePayloadFromForm({ ...DEFAULT_THEME_FORM, console_prelude: null });

        expect(provider.site_name).toBe('');
        expect(theme.console_prelude).toBe('');
    });

    test('themePayloadFromForm trims text values and coerces numeric strings', () => {
        const payload = themePayloadFromForm({
            ...DEFAULT_THEME_FORM,
            seo_meta_title: '  Title  ',
            console_prompt: '  prompt  ',
            border_radius: '16' as unknown as number,
        });

        expect(payload.seo_meta_title).toBe('Title');
        expect(payload.console_prompt).toBe('prompt');
        expect(payload.border_radius).toBe(16);
    });
});

describe('snapshot equality and reset helpers', () => {
    const snapshot = () => ({ provider: { ...PROVIDER_DEFAULTS }, theme: { ...DEFAULT_THEME_FORM } });

    test('two identical snapshots are equal', () => {
        expect(sameSnapshot(snapshot(), snapshot())).toBe(true);
    });

    test('a changed provider field or a changed theme field makes them differ', () => {
        const providerChange = snapshot();
        providerChange.provider.site_name = 'Changed';
        expect(sameSnapshot(snapshot(), providerChange)).toBe(false);

        const themeChange = snapshot();
        themeChange.theme.dark_primary = '#000000';
        expect(sameSnapshot(snapshot(), themeChange)).toBe(false);
    });

    test('a changed image field also makes snapshots differ', () => {
        const imageChange = snapshot();
        imageChange.theme.logo_dark = 'https://cdn.example.com/logo.png';
        expect(sameSnapshot(snapshot(), imageChange)).toBe(false);
    });
});
