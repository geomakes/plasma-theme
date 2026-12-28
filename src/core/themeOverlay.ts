import { useSyncExternalStore } from 'react';
import { notifyThemeChange } from '@pterodactyl/sdk/theme';
import plasmaLogo from '../assets/plasma-logo.svg';
import { isRecord } from './records';

/*
 * Theme setting values newer than the ones this page loaded with. The panel renders the settings
 * into the document once per page load, so a save needs this overlay to show without a reload: it
 * keeps the saved values, the Theme Editor draft on top of them, and writes to <html> the tokens and
 * attributes the panel would. No zod here: the theme entry imports it.
 */

export type ThemeValues = Readonly<Record<string, unknown>>;

interface DocumentTarget {
    readonly token?: string;
    readonly attribute?: string;
    readonly kind?: 'image' | 'px' | '%';
}

const COLOUR_ROLES = [
    'primary',
    'secondary',
    'neutral',
    'base',
    'muted',
    'inverted',
    'background',
    'background_secondary',
];

/** Where each setting lands on <html>: the `token`, `attribute`, type and unit of extension.json. */
export const DOCUMENT_TARGETS: Readonly<Record<string, DocumentTarget>> = {
    ...Object.fromEntries(
        ['dark', 'light'].flatMap((scheme) =>
            COLOUR_ROLES.map((role) => [`${scheme}_${role}`, { token: `--plasma-${scheme}-${role.replace('_', '-')}` }])
        )
    ),
    border_radius: { token: '--radius', kind: 'px' },
    font_family: { attribute: 'data-plasma-font' },
    logo_dark: { token: '--brand-logo', kind: 'image' },
    server_card: { attribute: 'data-plasma-server-card' },
    power_dock: { attribute: 'data-plasma-power-dock' },
    stat_card: { attribute: 'data-plasma-stat-card' },
    sidebar_item_style: { attribute: 'data-plasma-sidebar-item' },
    login_page: { attribute: 'data-plasma-login' },
    login_panel_bg_type: { attribute: 'data-plasma-login-panel' },
    login_panel_bg_image: { token: '--plasma-login-panel-image', kind: 'image' },
    login_panel_gradient_start: { token: '--plasma-login-gradient-start' },
    login_panel_gradient_end: { token: '--plasma-login-gradient-end' },
    shell_style: { attribute: 'data-plasma-shell' },
    dashboard_grid: { attribute: 'data-plasma-grid' },
    live_usage_position: { attribute: 'data-plasma-live-usage' },
    stat_tiles: { attribute: 'data-plasma-stat-tiles' },
    console_font_size: { token: '--plasma-console-font-size', kind: 'px' },
    auth_background_image: { token: '--plasma-auth-background', kind: 'image' },
    auth_overlay_darkness: { token: '--plasma-auth-overlay', kind: '%' },
    home_background_image: { token: '--plasma-home-background', kind: 'image' },
    home_overlay_darkness: { token: '--plasma-home-overlay', kind: '%' },
    server_page_background: { attribute: 'data-plasma-server-bg' },
    console_prelude_color: { token: '--plasma-console-prelude' },
    global_keybinds: { attribute: 'data-plasma-keybinds' },
};

let saved: ThemeValues | null = null;
let draft: ThemeValues | null = null;
let overlay: ThemeValues | null = null;
const listeners = new Set<() => void>();
/** The attribute values the panel rendered, kept from the first write so a discarded draft restores them. */
const renderedAttributes = new Map<string, string | null>();

function tokenValue(value: unknown, kind: DocumentTarget['kind']): string {
    // `initial` unsets a custom property, which removing the inline value cannot do: the panel's
    // own stylesheet would show the previous image again.
    if (value === null || value === undefined || value === '') return 'initial';
    if (kind === 'image') return `url(${JSON.stringify(String(value))})`;

    return `${String(value)}${kind ?? ''}`;
}

function writeDocument(): void {
    const root = document.documentElement;
    for (const [key, { token, attribute, kind }] of Object.entries(DOCUMENT_TARGETS)) {
        const covered = overlay !== null && key in overlay;
        const value = overlay?.[key];
        if (token !== undefined) {
            if (covered) root.style.setProperty(token, tokenValue(value, kind));
            else root.style.removeProperty(token);
        }
        if (attribute === undefined) continue;
        if (covered && value !== null && value !== undefined) {
            if (!renderedAttributes.has(attribute)) renderedAttributes.set(attribute, root.getAttribute(attribute));
            root.setAttribute(attribute, String(value));
        } else if (renderedAttributes.has(attribute)) {
            const rendered = renderedAttributes.get(attribute) ?? null;
            if (rendered === null) root.removeAttribute(attribute);
            else root.setAttribute(attribute, rendered);
        }
    }
    notifyThemeChange();
}

/** The settings the tab icon comes from, best first: the same order as app/Theme/FaviconHeadTags.php. */
const ICON_SETTINGS = ['favicon', 'logo_dark', 'logo_light'];

/** The settings this page was delivered with; the icon is written outside React. */
function deliveredSettings(): ThemeValues {
    const site: unknown = Reflect.get(window, 'SiteConfiguration');
    const theme = isRecord(site) ? site.theme : undefined;

    return isRecord(theme) && isRecord(theme.settings) ? theme.settings : {};
}

/** Points the tab icon at the uploaded favicon or logo, and back at the Plasma one without any. */
function writeFavicon(): void {
    if (overlay === null || !ICON_SETTINGS.some((key) => key in (overlay ?? {}))) return;
    const settings = { ...deliveredSettings(), ...overlay };
    const uploaded = ICON_SETTINGS.map((key) => settings[key]).find((url) => typeof url === 'string' && url !== '');
    const icon = typeof uploaded === 'string' ? uploaded : plasmaLogo;
    for (const link of document.head.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')) {
        if (link.getAttribute('href') === icon) continue;
        link.removeAttribute('type');
        link.removeAttribute('sizes');
        link.href = icon;
    }
}

function publish(): void {
    overlay = saved === null && draft === null ? null : { ...saved, ...draft };
    writeDocument();
    writeFavicon();
    listeners.forEach((listener) => listener());
}

/** Overlays the Theme Editor draft on the page; null discards it and shows the saved values again. */
export function setThemeSettingsPreview(values: unknown): void {
    draft = isRecord(values) ? { ...values } : null;
    publish();
}

/** Merges values that are now stored in the panel over the ones this page loaded with. */
export function applySavedThemeSettings(values: ThemeValues): void {
    saved = { ...saved, ...values };
    publish();
}

/** Forgets every overlay (tests). */
export function resetThemeOverlay(): void {
    saved = null;
    draft = null;
    publish();
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

function getOverlay(): ThemeValues | null {
    return overlay;
}

/** The newer values, or null while the page still shows exactly what it loaded. */
export function useThemeOverlay(): ThemeValues | null {
    return useSyncExternalStore(subscribe, getOverlay, getOverlay);
}
