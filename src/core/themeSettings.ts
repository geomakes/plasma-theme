import { useMemo } from 'react';
import { z } from './zod';
import { useThemeSettings } from '@pterodactyl/sdk/theme';
import type { ThemeSettings } from '../theme-types';
import { isRecord } from './records';
import { useThemeOverlay } from './themeOverlay';
import { DEFAULT_FONT_ID, FONT_OPTIONS, type FontId } from './fonts';

/*
 * The theme settings (extension.json `theme.settings`) as JS reads them. The panel already writes
 * their tokens and attributes for CSS; this is for the few values code needs (logos, layout choices).
 * Values are validated with the manifest defaults as fallbacks, because a settings object outside the
 * panel (tests, a preview draft) may be partial. Lazy modules only: it brings zod into the bundle.
 */

const COLOR = /^(?:#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|oklch\([^)]*\))$/i;

function color(fallback: string) {
    return z.string().regex(COLOR).catch(fallback);
}

function choice<const T extends readonly [string, ...string[]]>(options: T, fallback: T[number]) {
    return z.enum(options).catch(fallback);
}

const image = z.string().min(1).nullable().catch(null);

const fontIds = FONT_OPTIONS.map((option) => option.id);

function isFontTuple(ids: readonly FontId[]): ids is readonly [FontId, ...FontId[]] {
    return ids.length > 0;
}

if (!isFontTuple(fontIds)) {
    throw new Error('FONT_OPTIONS must list at least one font.');
}

export const themeSettingsSchema = z.object({
    dark_primary: color('#dc2626'),
    dark_secondary: color('#7dd3fc'),
    dark_neutral: color('#262b31'),
    dark_base: color('#f3f4f6'),
    dark_muted: color('#9ca3af'),
    dark_inverted: color('#ffffff'),
    dark_background: color('#0b0d10'),
    dark_background_secondary: color('#14171c'),
    light_primary: color('#b31919'),
    light_secondary: color('#04628a'),
    light_neutral: color('#dfe2e7'),
    light_base: color('#14171c'),
    light_muted: color('#565c67'),
    light_inverted: color('#ffffff'),
    light_background: color('#f5f6f8'),
    light_background_secondary: color('#ffffff'),
    border_radius: z
        .number()
        .finite()
        .transform((value) => Math.min(24, Math.max(0, Math.round(value))))
        .catch(12),
    font_family: z.enum(fontIds).catch(DEFAULT_FONT_ID),
    logo_dark: image,
    logo_light: image,
    favicon: image,
    server_card: choice(['default', 'compact', 'minimal', 'detailed'], 'default'),
    power_dock: choice(['sidebar', 'dock', 'dock_labels', 'topbar'], 'sidebar'),
    stat_card: choice(['default', 'centered', 'minimal', 'gradient', 'split'], 'default'),
    sidebar_item_style: choice(['default', 'solid', 'gradient', 'gradient_no_border', 'normal_pills'], 'default'),
    login_page: choice(['centered', 'minimal', 'split_left', 'split_card'], 'split_left'),
    login_panel_bg_type: choice(['image', 'gradient'], 'image'),
    login_panel_bg_image: image,
    login_panel_gradient_start: color('#dc2626'),
    login_panel_gradient_end: color('#0b0d10'),
    shell_style: choice(['sidebar', 'topbar', 'rail', 'dock'], 'sidebar'),
    dashboard_grid: choice(['stacked', 'two', 'three'], 'two'),
    quick_actions_order: z.string().catch('support,billing,deploy,community'),
    live_usage_position: choice(['right', 'below', 'above', 'terminal'], 'right'),
    live_usage_graphs: z.string().catch('cpu,memory,network'),
    stat_tiles: z.boolean().catch(true),
    console_font_size: z
        .number()
        .finite()
        .transform((value) => Math.min(20, Math.max(10, Math.round(value))))
        .catch(13),
    auth_background_image: image,
    auth_overlay_darkness: z
        .number()
        .finite()
        .transform((value) => Math.min(90, Math.max(0, Math.round(value))))
        .catch(55),
    home_background_image: image,
    home_overlay_darkness: z
        .number()
        .finite()
        .transform((value) => Math.min(90, Math.max(0, Math.round(value))))
        .catch(35),
    server_page_background: choice(['solid', 'egg'], 'solid'),
    console_prompt: z.string().catch('plasma@console~'),
    console_prelude: z.string().catch('say Welcome to Plasma Network'),
    console_prelude_color: color('#fbbf24'),
    ignored_backup_paths: z.string().catch('node_modules\ncache\nlogs/latest.log'),
    global_keybinds: z.boolean().catch(true),
    allow_startup_command: z.boolean().catch(true),
    allow_startup_variables: z.boolean().catch(true),
    allow_docker_image: z.boolean().catch(true),
    file_manager: choice(['codemirror', 'monaco'], 'codemirror'),
    sftp_host_overrides: z.string().catch(''),
    language_switcher: z.boolean().catch(false),
    seo_indexing: z.boolean().catch(true),
    seo_meta_title: z.string().catch(''),
    seo_meta_description: z.string().catch(''),
}) satisfies z.ZodType<ThemeSettings>;

export function parseThemeSettings(raw: unknown): ThemeSettings {
    return themeSettingsSchema.parse(isRecord(raw) ? raw : {});
}

/** The theme settings as the page loaded them, validated, with any newer saved or draft value on top. */
export function usePlasmaSettings(): ThemeSettings {
    const loaded = useThemeSettings<Readonly<Record<string, unknown>>>();
    const overlay = useThemeOverlay();

    return useMemo(() => parseThemeSettings(overlay === null ? loaded : { ...loaded, ...overlay }), [loaded, overlay]);
}
