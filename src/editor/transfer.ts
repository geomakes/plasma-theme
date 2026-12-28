import { z } from '../core/zod';
import {
    BILLING_PLATFORM_OPTIONS,
    CAPTCHA_PROVIDER_OPTIONS,
    DEFAULT_THEME_FORM,
    FONT_OPTIONS_UI,
    LOGIN_PAGE_OPTIONS,
    LOGIN_PANEL_OPTIONS,
    PLAYER_COUNT_OPTIONS,
    POWER_DOCK_OPTIONS,
    PROVIDER_COPY,
    PROVIDER_DEFAULTS,
    PROVIDER_FORM_KEYS,
    SECRET_KEYS,
    SERVER_CARD_OPTIONS,
    SIDEBAR_ITEM_OPTIONS,
    SIDE_CONSOLE_POSITION_OPTIONS,
    STAT_CARD_OPTIONS,
    THEME_IMAGE_KEYS,
    THEME_KEYS,
    isProviderFormKey,
    isProviderNumber,
    isThemeImageKey,
    isThemeKey,
    type ProviderFieldKey,
    type ProviderForm,
    type ThemeForm,
} from './editorModel';
import type { EditorSnapshot } from './editorState';
import { providerPayloadFromForm, themePayloadFromForm } from './editorState';

/*
 * Export / Import of the editor's settings.
 *
 * Choice (also shown in the Import hint): an import is data, never a credential channel. The
 * exported file is a flat JSON object of the 28 non-secret provider settings and every non-image
 * theme setting. Export omits the four write-only secrets and every image field (images are
 * uploaded in the editor). Import refuses a file that names a secret or image key, and it never
 * touches the secret inputs, so a secret is only ever stored when an administrator types it in the
 * form. Unknown keys are refused too instead of being merged blindly.
 */

export const EXPORT_FILENAME = 'plasma-theme.json';
export const EXPORTED_KEYS: readonly string[] = [
    ...PROVIDER_FORM_KEYS,
    ...THEME_KEYS.filter((key) => !isThemeImageKey(key)),
];

const ALLOWED_KEYS: ReadonlySet<string> = new Set(EXPORTED_KEYS);
const SECRET_KEYS_SET: ReadonlySet<string> = new Set(SECRET_KEYS);
const IMAGE_KEYS_SET: ReadonlySet<string> = new Set(THEME_IMAGE_KEYS);

/** A portable, typed snapshot of everything a settings JSON file carries. */
export type ExportedSettings = Readonly<Record<string, string | number | boolean>>;

export function buildExport(snapshot: EditorSnapshot): ExportedSettings {
    return {
        ...providerPayloadFromForm(snapshot.provider),
        ...themePayloadFromForm(snapshot.theme),
    };
}

export function serializeExport(snapshot: EditorSnapshot): string {
    return `${JSON.stringify(buildExport(snapshot), null, 4)}\n`;
}

const COLOUR = /^(?:#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|oklch\([^)]*\))$/i;

const PROVIDER_SELECTS: Readonly<Record<string, readonly string[]>> = {
    billing_platform: BILLING_PLATFORM_OPTIONS.map((option) => option.value),
    captcha_provider: CAPTCHA_PROVIDER_OPTIONS.map((option) => option.value),
    player_count_placement: PLAYER_COUNT_OPTIONS.map((option) => option.value),
    side_console_position: SIDE_CONSOLE_POSITION_OPTIONS.map((option) => option.value),
};

const THEME_SELECTS: Readonly<Record<string, readonly string[]>> = {
    server_card: SERVER_CARD_OPTIONS.map((option) => option.value),
    power_dock: POWER_DOCK_OPTIONS.map((option) => option.value),
    stat_card: STAT_CARD_OPTIONS.map((option) => option.value),
    sidebar_item_style: SIDEBAR_ITEM_OPTIONS.map((option) => option.value),
    login_page: LOGIN_PAGE_OPTIONS.map((option) => option.value),
    login_panel_bg_type: LOGIN_PANEL_OPTIONS.map((option) => option.value),
    font_family: FONT_OPTIONS_UI.map((option) => option.value),
    // Settings added after the first export: keep the option lists in sync with
    // `themeSettingsSchema` (src/core/themeSettings.ts), which is what the app validates against.
    shell_style: ['sidebar', 'topbar', 'rail', 'dock'],
    dashboard_grid: ['stacked', 'two', 'three'],
    live_usage_position: ['right', 'below', 'above', 'terminal'],
    server_page_background: ['solid', 'egg'],
    file_manager: ['codemirror', 'monaco'],
};

/** Integer theme settings and their allowed range (same limits as `themeSettingsSchema`). */
const THEME_NUMBERS: Readonly<Record<string, readonly [number, number]>> = {
    border_radius: [0, 24],
    console_font_size: [10, 20],
    auth_overlay_darkness: [0, 90],
    home_overlay_darkness: [0, 90],
};

const THEME_BOOLEANS: readonly string[] = [
    'stat_tiles',
    'global_keybinds',
    'allow_startup_command',
    'allow_startup_variables',
    'allow_docker_image',
    'language_switcher',
    'seo_indexing',
];

/** Free-text theme settings: prompts, SEO copy, path lists, CSV orders. */
const THEME_TEXT: readonly string[] = [
    'quick_actions_order',
    'live_usage_graphs',
    'console_prompt',
    'console_prelude',
    'ignored_backup_paths',
    'sftp_host_overrides',
    'seo_meta_title',
    'seo_meta_description',
];

/** Theme settings validated as colours. */
const THEME_COLOURS: readonly string[] = [
    'dark_primary',
    'dark_secondary',
    'dark_neutral',
    'dark_base',
    'dark_muted',
    'dark_inverted',
    'dark_background',
    'dark_background_secondary',
    'light_primary',
    'light_secondary',
    'light_neutral',
    'light_base',
    'light_muted',
    'light_inverted',
    'light_background',
    'light_background_secondary',
    'login_panel_gradient_start',
    'login_panel_gradient_end',
    'console_prelude_color',
];

export type ThemeImportKind = 'number' | 'select' | 'boolean' | 'colour' | 'text';

/** What the import validator expects for a theme setting; null for images (never imported). */
export function themeImportKind(key: string): ThemeImportKind | null {
    if (isThemeImageKey(key)) return null;
    if (THEME_NUMBERS[key] !== undefined) return 'number';
    if (THEME_SELECTS[key] !== undefined) return 'select';
    if (THEME_BOOLEANS.includes(key)) return 'boolean';
    if (THEME_COLOURS.includes(key)) return 'colour';
    if (THEME_TEXT.includes(key)) return 'text';

    return null;
}

const NUMBER_BOUNDS: Partial<Record<ProviderFieldKey, readonly [number, number]>> = {
    ram_upgrade_threshold: [50, 100],
    trash_auto_delete_hours: [1, 8760],
    side_console_width: [280, 720],
};

function choice(value: string, allowed: readonly string[]): boolean {
    return allowed.includes(value);
}

function buildShape(): Record<string, z.ZodType> {
    const shape: Record<string, z.ZodType> = {};

    for (const key of PROVIDER_FORM_KEYS) {
        if (typeof PROVIDER_DEFAULTS[key] === 'boolean') {
            shape[key] = z.boolean().optional();
        } else if (isProviderNumber(key)) {
            const bounds = NUMBER_BOUNDS[key] ?? [0, 100000];
            shape[key] = z.number().int().min(bounds[0]).max(bounds[1]).optional();
        } else if (PROVIDER_SELECTS[key] !== undefined) {
            const allowed = PROVIDER_SELECTS[key] ?? [];
            shape[key] = z
                .string()
                .refine((value) => choice(value, allowed), { message: `Choose one of: ${allowed.join(', ')}.` })
                .optional();
        } else {
            shape[key] = z.string().optional();
        }
    }

    for (const key of THEME_KEYS) {
        const kind = themeImportKind(key);
        if (kind === null) continue;

        if (kind === 'number') {
            const bounds = THEME_NUMBERS[key] ?? [0, 0];
            shape[key] = z.number().int().min(bounds[0]).max(bounds[1]).optional();
        } else if (kind === 'select') {
            const allowed = THEME_SELECTS[key] ?? [];
            shape[key] = z
                .string()
                .refine((value) => choice(value, allowed), { message: `Choose one of: ${allowed.join(', ')}.` })
                .optional();
        } else if (kind === 'boolean') {
            shape[key] = z.boolean().optional();
        } else if (kind === 'colour') {
            shape[key] = z.string().regex(COLOUR, 'Enter a colour such as #bd93f9 or oklch(0.7 0.1 280).').optional();
        } else {
            shape[key] = z.string().optional();
        }
    }

    return shape;
}

const importSchema = z.object(buildShape());

interface LinkRule {
    readonly key: ProviderFieldKey;
    readonly pattern: RegExp;
    readonly message: string;
}

const LINK_RULES: readonly LinkRule[] = [
    { key: 'discord_invite_link', pattern: /^https:\/\/\S+$/, message: 'Use an https:// invite link.' },
    {
        key: 'support_link',
        pattern: /^(?:https:\/\/|mailto:)\S+$/,
        message: 'Use an https:// page or a mailto: address.',
    },
    { key: 'billing_url', pattern: /^https:\/\/\S+$/, message: 'Use an https:// URL.' },
    {
        key: 'ram_upgrade_link',
        pattern: /^(?:\/(?!\/)\S*|https?:\/\/\S+)$/,
        message: 'Use a path such as /store or an http(s) URL.',
    },
];

export type ImportOutcome =
    | {
          readonly ok: true;
          /** Only the fields present in the file; values are already converted to form types. */
          readonly provider: Partial<ProviderForm>;
          readonly theme: Partial<ThemeForm>;
          readonly keys: readonly string[];
      }
    | { readonly ok: false; readonly error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function refusedKeysMessage(keys: readonly string[]): string | null {
    const secrets = keys.filter((key) => SECRET_KEYS_SET.has(key));
    if (secrets.length > 0) {
        return `Secret settings are not imported from a file: ${secrets.join(', ')}. Type them in the form instead.`;
    }

    const images = keys.filter((key) => IMAGE_KEYS_SET.has(key));
    if (images.length > 0) {
        return `Images are uploaded in the editor, not imported from a file: ${images.join(', ')}.`;
    }

    return null;
}

/**
 * Validates an exported settings file. Partial files are welcome; types, ranges, option values,
 * colours and link shapes are checked, and secret or image keys are refused with a specific error.
 */
export function parseImport(text: string): ImportOutcome {
    let raw: unknown;
    try {
        raw = JSON.parse(text);
    } catch {
        return { ok: false, error: 'That file is not valid JSON.' };
    }

    if (!isRecord(raw)) {
        return { ok: false, error: 'The file must contain a JSON object of setting names and values.' };
    }

    const entries = Object.entries(raw);
    if (entries.length === 0) {
        return { ok: false, error: 'The file contains no Plasma settings.' };
    }

    const keys = entries.map(([key]) => key);
    const refused = refusedKeysMessage(keys);
    if (refused !== null) return { ok: false, error: refused };

    const unknown = keys.filter((key) => !ALLOWED_KEYS.has(key));
    if (unknown.length > 0) {
        return { ok: false, error: `Unknown setting${unknown.length === 1 ? '' : 's'}: ${unknown.join(', ')}.` };
    }

    const parsed = importSchema.safeParse(raw);
    if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const where = issue === undefined ? '' : issue.path.map(String).join('.');

        return { ok: false, error: `${where === '' ? 'The file' : where}: ${issue?.message ?? 'is not valid.'}` };
    }

    const data: Record<string, unknown> = parsed.data;
    const provider: Partial<ProviderForm> = {};
    const theme: Partial<ThemeForm> = {};
    const imported: string[] = [];

    for (const [key, value] of Object.entries(data)) {
        if (value === undefined) continue;

        if (isProviderFormKey(key)) {
            provider[key] = typeof PROVIDER_DEFAULTS[key] === 'boolean' ? value === true : String(value);
            imported.push(key);
        } else if (isThemeKey(key)) {
            // Keep the form's own types: toggles stay booleans, numbers stay numbers; only text
            // settings are trimmed (the same shape themeFormFromSettings returns).
            const fallback = DEFAULT_THEME_FORM[key];
            theme[key] =
                typeof fallback === 'boolean'
                    ? value === true
                    : typeof fallback === 'number'
                      ? Number(value)
                      : String(value).trim();
            imported.push(key);
        }
    }

    for (const rule of LINK_RULES) {
        const value = provider[rule.key];
        if (value === undefined || value === '') continue;
        if (typeof value !== 'string' || !rule.pattern.test(value.trim())) {
            return { ok: false, error: `${PROVIDER_COPY[rule.key].label}: ${rule.message}` };
        }
        provider[rule.key] = value.trim();
    }

    if (imported.length === 0) {
        return { ok: false, error: 'The file contains no Plasma settings.' };
    }

    return { ok: true, provider, theme, keys: imported };
}

export const IMPORT_HINT =
    'Import merges the settings in a Plasma export file. Secrets and images are never imported: enter secrets in the form and upload images here.';
