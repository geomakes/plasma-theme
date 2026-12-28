import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
    DEFAULT_THEME_FORM,
    PROVIDER_DEFAULTS,
    PROVIDER_FORM_KEYS,
    SECRET_KEYS,
    THEME_IMAGE_KEYS,
    THEME_KEYS,
    isThemeImageKey,
} from './editorModel';
import type { EditorSnapshot } from './editorState';
import {
    EXPORTED_KEYS,
    EXPORT_FILENAME,
    IMPORT_HINT,
    buildExport,
    parseImport,
    serializeExport,
    themeImportKind,
} from './transfer';

/*
 * Export/import is a data-only channel: no secret may ever travel in a file, nor may a file put a
 * value into a secret or an image field. These tests pin the allow-list, the refusals and the
 * validation messages of every field family (numbers, selects, colours, links).
 */

function defaultSnapshot(): EditorSnapshot {
    return {
        provider: { ...PROVIDER_DEFAULTS },
        theme: { ...DEFAULT_THEME_FORM },
    };
}

describe('what an export may carry', () => {
    test('includes every provider and non-image theme setting, and nothing else', () => {
        const themeKeys = THEME_KEYS.filter((key) => !isThemeImageKey(key));

        expect(EXPORTED_KEYS).toHaveLength(PROVIDER_FORM_KEYS.length + themeKeys.length);
        expect(new Set(EXPORTED_KEYS).size).toBe(EXPORTED_KEYS.length);
        for (const key of [...PROVIDER_FORM_KEYS, ...themeKeys]) expect(EXPORTED_KEYS).toContain(key);
    });

    test.each([...SECRET_KEYS, ...THEME_IMAGE_KEYS])('never includes the secret/image key %s', (key) => {
        expect(EXPORTED_KEYS).not.toContain(key);

        const exported = buildExport(defaultSnapshot());
        expect(Object.keys(exported)).not.toContain(key);
    });

    test('builds a flat object of primitives, with numbers and booleans typed', () => {
        const exported = buildExport(defaultSnapshot());

        expect(Object.keys(exported).sort()).toEqual([...EXPORTED_KEYS].sort());
        for (const value of Object.values(exported)) {
            expect(['string', 'number', 'boolean']).toContain(typeof value);
        }
        expect(exported.border_radius).toBe(12);
        expect(exported.console_font_size).toBe(13);
        expect(exported.dark_primary).toBe('#dc2626');
        expect(exported.stat_tiles).toBe(true);
        expect(exported.ram_upgrade_threshold).toBe(85);
    });

    test('uses the export filename and the documented hint', () => {
        expect(EXPORT_FILENAME).toBe('plasma-theme.json');
        expect(IMPORT_HINT).toContain('Secrets and images are never imported');
    });

    test('serializes to a pretty, newline-terminated JSON document that parses back identically', () => {
        const snapshot = defaultSnapshot();
        const text = serializeExport(snapshot);

        expect(text.endsWith('\n')).toBe(true);
        expect(text).toContain('\n    "');
        expect(JSON.parse(text)).toEqual(buildExport(snapshot));
        expect(text).not.toContain('billing_api_key');
        expect(text).not.toContain('logo_dark');
    });
});

describe('theme import classification covers every setting', () => {
    test('every non-image theme setting has a kind and every image setting has none', () => {
        for (const key of THEME_KEYS) {
            if (isThemeImageKey(key)) {
                expect(themeImportKind(key)).toBeNull();
            } else {
                expect(themeImportKind(key), key).not.toBeNull();
                expect(['number', 'select', 'boolean', 'colour', 'text']).toContain(themeImportKind(key));
            }
        }
    });

    test('classifies the settings added after the first export', () => {
        expect(themeImportKind('shell_style')).toBe('select');
        expect(themeImportKind('dashboard_grid')).toBe('select');
        expect(themeImportKind('file_manager')).toBe('select');
        expect(themeImportKind('console_font_size')).toBe('number');
        expect(themeImportKind('stat_tiles')).toBe('boolean');
        expect(themeImportKind('ignored_backup_paths')).toBe('text');
        expect(themeImportKind('seo_indexing')).toBe('boolean');
        expect(themeImportKind('logo_dark')).toBeNull();
    });

    test('a key that is not a theme setting has no kind', () => {
        expect(themeImportKind('site_name')).toBeNull();
    });
});

describe('the import accepts what the manifest allows', () => {
    interface ManifestSetting {
        readonly type: string;
        readonly min?: number;
        readonly max?: number;
        readonly options?: Readonly<Record<string, string>>;
    }
    const manifest = JSON.parse(readFileSync('extension.json', 'utf8')) as {
        readonly theme: { readonly settings: Readonly<Record<string, ManifestSetting>> };
    };
    const settings = Object.entries(manifest.theme.settings);
    const accepts = (key: string, value: unknown) => parseImport(JSON.stringify({ [key]: value })).ok;

    test.each(settings.filter(([, setting]) => setting.options !== undefined))('every option of %s', (key, setting) => {
        for (const value of Object.keys(setting.options ?? {})) expect(accepts(key, value), value).toBe(true);
        expect(accepts(key, 'not-an-option')).toBe(false);
    });

    test.each(settings.filter(([, setting]) => setting.type === 'number'))('the range of %s', (key, setting) => {
        const { min = Number.NaN, max = Number.NaN } = setting;

        expect(accepts(key, min)).toBe(true);
        expect(accepts(key, max)).toBe(true);
        expect(accepts(key, min - 1)).toBe(false);
        expect(accepts(key, max + 1)).toBe(false);
    });
});

describe('parseImport: shape refusals', () => {
    test('rejects malformed JSON with a readable error', () => {
        expect(parseImport('{oops')).toEqual({ ok: false, error: 'That file is not valid JSON.' });
    });

    test.each(['[]', '[{"site_name":"x"}]', '"text"', '42', 'true', 'null'])(
        'rejects the non-object JSON document %s',
        (text) => {
            expect(parseImport(text)).toEqual({
                ok: false,
                error: 'The file must contain a JSON object of setting names and values.',
            });
        }
    );

    test('rejects an empty object', () => {
        expect(parseImport('{}')).toEqual({ ok: false, error: 'The file contains no Plasma settings.' });
    });

    test('rejects a file that names any secret, listing them', () => {
        const outcome = parseImport(
            JSON.stringify({ site_name: 'X', billing_api_key: 'sk-live', captcha_secret_key: 'c' })
        );

        expect(outcome.ok).toBe(false);
        if (!outcome.ok) {
            expect(outcome.error).toContain('Secret settings are not imported from a file');
            expect(outcome.error).toContain('billing_api_key');
            expect(outcome.error).toContain('captcha_secret_key');
        }
    });

    test('rejects a file that names an image, before looking at anything else', () => {
        const outcome = parseImport(JSON.stringify({ logo_dark: 'https://x/logo.png' }));

        expect(outcome.ok).toBe(false);
        if (!outcome.ok) {
            expect(outcome.error).toContain('Images are uploaded in the editor');
            expect(outcome.error).toContain('logo_dark');
        }
    });

    test('rejects unknown keys instead of merging them blindly', () => {
        const single = parseImport(JSON.stringify({ site_name: 'X', nope: 1 }));
        const several = parseImport(JSON.stringify({ foo: 1, bar: 2 }));

        expect(single.ok).toBe(false);
        if (!single.ok) expect(single.error).toBe('Unknown setting: nope.');
        expect(several.ok).toBe(false);
        if (!several.ok) expect(several.error).toBe('Unknown settings: foo, bar.');
    });
});

describe('parseImport: field validation', () => {
    test('refuses an out-of-range integer setting', () => {
        const outcome = parseImport(JSON.stringify({ border_radius: 25 }));

        expect(outcome.ok).toBe(false);
        if (!outcome.ok) {
            expect(outcome.error).toContain('border_radius');
            expect(outcome.error).not.toContain('Unknown');
        }
    });

    test('refuses a non-integer number setting', () => {
        const outcome = parseImport(JSON.stringify({ border_radius: 8.5 }));

        expect(outcome.ok).toBe(false);
        if (!outcome.ok) expect(outcome.error).toContain('border_radius');
    });

    test('refuses a value outside a select option', () => {
        const outcome = parseImport(JSON.stringify({ sidebar_item_style: 'neon' }));

        expect(outcome.ok).toBe(false);
        if (!outcome.ok) {
            expect(outcome.error).toContain('sidebar_item_style');
            expect(outcome.error).toContain('Choose one of');
        }
    });

    test.each([
        ['ram_upgrade_threshold', 50, 100],
        ['trash_auto_delete_hours', 1, 8760],
        ['side_console_width', 280, 720],
    ])('keeps %s between %i and %i', (key, min, max) => {
        const accepts = (value: number) => parseImport(JSON.stringify({ [key]: value })).ok;

        expect([min - 1, min, max, max + 1].map(accepts)).toEqual([false, true, true, false]);
    });

    test('names the provider options when the value is not one of them', () => {
        expect(parseImport(JSON.stringify({ side_console_position: 'top' }))).toEqual({
            ok: false,
            error: 'side_console_position: Choose one of: right, left.',
        });
    });

    test('refuses a colour that is not a hex or oklch value', () => {
        const outcome = parseImport(JSON.stringify({ dark_primary: 'red; background:url(//evil)' }));

        expect(outcome.ok).toBe(false);
        if (!outcome.ok) {
            expect(outcome.error).toContain('dark_primary');
            expect(outcome.error).toContain('Enter a colour');
        }
    });

    test('accepts oklch colours', () => {
        const outcome = parseImport(JSON.stringify({ light_primary: 'oklch(0.7 0.1 280)' }));

        expect(outcome.ok).toBe(true);
        if (outcome.ok) expect(outcome.theme.light_primary).toBe('oklch(0.7 0.1 280)');
    });

    test('refuses a non-boolean toggle', () => {
        const outcome = parseImport(JSON.stringify({ stat_tiles: 'yes' }));

        expect(outcome.ok).toBe(false);
        if (!outcome.ok) expect(outcome.error).toContain('stat_tiles');
    });
});

describe('parseImport: link shapes', () => {
    test('refuses a plain http Discord invite', () => {
        const outcome = parseImport(JSON.stringify({ discord_invite_link: 'http://discord.gg/abc' }));

        expect(outcome).toEqual({
            ok: false,
            error: 'Discord invite URL: Use an https:// invite link.',
        });
    });

    test('refuses a javascript: billing URL', () => {
        const outcome = parseImport(JSON.stringify({ billing_url: 'javascript:alert(1)' }));

        expect(outcome.ok).toBe(false);
        if (!outcome.ok) expect(outcome.error).toContain('Billing URL');
    });

    test('refuses a protocol-relative RAM upgrade link', () => {
        const outcome = parseImport(JSON.stringify({ ram_upgrade_link: '//evil.example/store' }));

        expect(outcome.ok).toBe(false);
        if (!outcome.ok)
            expect(outcome.error).toBe('Upgrade button link: Use a path such as /store or an http(s) URL.');
    });

    test('accepts an https invite and a mailto support link, trimming both', () => {
        const outcome = parseImport(
            JSON.stringify({
                discord_invite_link: ' https://discord.gg/abc ',
                support_link: ' mailto:help@example.com ',
            })
        );

        expect(outcome.ok).toBe(true);
        if (outcome.ok) {
            expect(outcome.provider.discord_invite_link).toBe('https://discord.gg/abc');
            expect(outcome.provider.support_link).toBe('mailto:help@example.com');
        }
    });

    test('allows an empty link, which simply skips the rule', () => {
        const outcome = parseImport(JSON.stringify({ discord_invite_link: '' }));

        expect(outcome.ok).toBe(true);
        if (outcome.ok) expect(outcome.provider.discord_invite_link).toBe('');
    });
});

describe('parseImport: accepted files', () => {
    test('returns the partial provider and theme with the imported key list', () => {
        const outcome = parseImport(
            JSON.stringify({ site_name: 'My Network', dark_primary: '#112233', border_radius: 8, show_topbar: false })
        );

        expect(outcome.ok).toBe(true);
        if (!outcome.ok) return;
        expect(outcome.provider).toEqual({ site_name: 'My Network', show_topbar: false });
        expect(outcome.theme).toEqual({ dark_primary: '#112233', border_radius: 8 });
        expect([...outcome.keys].sort()).toEqual(['border_radius', 'dark_primary', 'show_topbar', 'site_name']);
    });

    test('converts numeric provider fields back to form strings and theme numbers to numbers', () => {
        const outcome = parseImport(JSON.stringify({ side_console_width: 420, console_font_size: 15 }));

        expect(outcome.ok).toBe(true);
        if (!outcome.ok) return;
        expect(outcome.provider.side_console_width).toBe('420');
        expect(outcome.theme.console_font_size).toBe(15);
    });

    test('round-trips a full export: everything exported comes back equal', () => {
        const snapshot = defaultSnapshot();
        const outcome = parseImport(serializeExport(snapshot));
        expect(outcome.ok).toBe(true);
        if (!outcome.ok) return;
        expect([...outcome.keys].sort()).toEqual([...EXPORTED_KEYS].sort());
        expect(outcome.provider).toEqual(
            Object.fromEntries(PROVIDER_FORM_KEYS.map((key) => [key, snapshot.provider[key]]))
        );
        for (const key of THEME_KEYS) {
            if (isThemeImageKey(key)) continue;
            expect(outcome.theme[key]).toEqual(snapshot.theme[key]);
        }
    });
});
