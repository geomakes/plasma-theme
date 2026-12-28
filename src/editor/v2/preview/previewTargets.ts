import type { SectionId } from '../types';

/*
 * Which page of the panel shows each setting. The preview opens it when the setting changes, so an
 * administrator always sees what he is editing. Settings that no page can show say in words what
 * they will do instead.
 */

export const PREVIEW_PAGES = [
    { id: 'dashboard', label: 'Dashboard', path: '/' },
    { id: 'server', label: 'Server', path: '/server/survival/dashboard' },
    { id: 'console', label: 'Console', path: '/server/survival' },
    { id: 'startup', label: 'Startup', path: '/server/survival/startup' },
    { id: 'files', label: 'Files', path: '/server/survival/files' },
    { id: 'account', label: 'Account', path: '/account' },
    { id: 'login', label: 'Login', path: '/auth/login' },
    { id: 'search', label: 'Search result', path: 'Search engines' },
] as const;

export type PreviewPage = (typeof PREVIEW_PAGES)[number]['id'];

export interface PreviewTarget {
    readonly page?: PreviewPage | ((value: unknown) => PreviewPage);
    readonly scheme?: 'dark' | 'light';
    /** What the setting does, for one that changes nothing a page can show. */
    readonly effect?: (value: unknown) => string;
    /** Another setting this one needs before it shows. */
    readonly needs?: Requirement;
}

type SettingValues = Readonly<Record<string, unknown>>;

interface Requirement {
    readonly met: (values: SettingValues) => boolean;
    readonly note: string;
}

const text = (value: unknown): string => String(value ?? '').trim();
const listLines = (value: unknown): string =>
    text(value)
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '')
        .join(', ');
const on = (value: unknown, yes: string, no: string): string => (value === true ? yes : no);

const filled = (key: string, note: string): Requirement => ({ met: (values) => text(values[key]) !== '', note });
const enabled = (key: string, note: string): Requirement => ({ met: (values) => values[key] === true, note });

const RAM_ALERT = enabled('ram_upgrade_enabled', 'Shows once the RAM upgrade alert is on.');
const SIDE_CONSOLE = enabled('side_console_enabled', 'Shows once the side console is on.');
const GRADIENT: Requirement = {
    met: (values) =>
        values.login_panel_bg_type === 'gradient' && ['split_left', 'split_card'].includes(text(values.login_page)),
    note: 'Shows when the login page is split and its panel background is Gradient.',
};

export const PREVIEW_TARGETS: Readonly<Record<string, PreviewTarget>> = {
    // Theme settings (extension.json)
    border_radius: {},
    font_family: {},
    logo_dark: { scheme: 'dark' },
    logo_light: { scheme: 'light' },
    favicon: {
        effect: (value) =>
            text(value) === '' ? 'Browser tab icon: the Plasma logo.' : 'Browser tab icon: your image.',
    },
    server_card: { page: 'dashboard' },
    power_dock: { page: 'console' },
    stat_card: { page: 'console', needs: enabled('stat_tiles', 'Shows once the stat row is on.') },
    stat_tiles: { page: 'console' },
    sidebar_item_style: {},
    login_page: { page: 'login' },
    login_panel_bg_type: { page: 'login' },
    login_panel_bg_image: { page: 'login' },
    login_panel_gradient_start: { page: 'login', needs: GRADIENT },
    login_panel_gradient_end: { page: 'login', needs: GRADIENT },
    shell_style: { page: 'dashboard' },
    dashboard_grid: { page: 'dashboard' },
    quick_actions_order: { page: 'dashboard' },
    live_usage_position: { page: 'console' },
    live_usage_graphs: { page: 'console' },
    console_font_size: { page: 'console' },
    auth_background_image: { page: 'login' },
    auth_overlay_darkness: {
        page: 'login',
        needs: filled('auth_background_image', 'Shows once there is an auth background image.'),
    },
    home_background_image: { page: 'dashboard' },
    home_overlay_darkness: {
        page: 'dashboard',
        needs: filled('home_background_image', 'Shows once there is a home background image.'),
    },
    server_page_background: { page: 'server' },
    console_prompt: { page: 'console' },
    console_prelude: { page: 'console' },
    console_prelude_color: {
        page: 'console',
        needs: filled('console_prelude', 'Shows once the console prelude has text.'),
    },
    ignored_backup_paths: {
        effect: (value) =>
            text(value) === '' ? 'New backups include every file.' : `New backups skip: ${listLines(value)}`,
    },
    global_keybinds: {
        effect: (value) => on(value, 'Ctrl/⌘ + K opens the server search on every page.', 'Ctrl/⌘ + K does nothing.'),
    },
    allow_startup_command: { effect: () => 'The panel keeps the startup command read-only.' },
    allow_startup_variables: { page: 'startup' },
    allow_docker_image: { page: 'startup' },
    file_manager: {
        effect: (value) =>
            `Files open in ${value === 'monaco' ? 'Monaco, the VS Code editor' : 'CodeMirror, the panel editor'}.`,
    },
    sftp_host_overrides: { page: 'server' },
    language_switcher: { page: 'dashboard' },
    seo_indexing: { page: 'search' },
    seo_meta_title: { page: 'search' },
    seo_meta_description: { page: 'search' },
    // Provider settings
    site_name: {},
    copyright_text: { page: 'dashboard' },
    discord_invite_link: {
        page: 'dashboard',
        needs: enabled('show_discord_navbar', 'Shows once the Discord icon is on.'),
    },
    show_discord_navbar: {
        page: 'dashboard',
        needs: filled('discord_invite_link', 'Shows once the Discord invite link is set.'),
    },
    show_email_navbar: { page: 'dashboard', needs: filled('support_link', 'Shows once the support link is set.') },
    support_link: {
        page: 'dashboard',
        needs: enabled('show_email_navbar', 'Shows once the support link is switched on.'),
    },
    show_topbar: { page: 'dashboard' },
    billing_enabled: { page: 'server', needs: filled('billing_url', 'Shows once the billing URL is set.') },
    billing_platform: { effect: (value) => `Plans are read from ${value === 'paymenter' ? 'Paymenter' : 'WHMCS'}.` },
    billing_url: { page: 'server', needs: enabled('billing_enabled', 'Shows once billing is on.') },
    ram_upgrade_enabled: { page: 'server' },
    ram_upgrade_threshold: { page: 'server', needs: RAM_ALERT },
    ram_upgrade_title: { page: 'server', needs: RAM_ALERT },
    ram_upgrade_text: { page: 'server', needs: RAM_ALERT },
    ram_upgrade_link: { page: 'server', needs: RAM_ALERT },
    player_count_enabled: { page: 'server' },
    player_count_placement: {
        page: (value) => (value === 'server_card' ? 'dashboard' : 'server'),
        needs: enabled('player_count_enabled', 'Shows once the player count is on.'),
    },
    trash_enabled: { page: 'files' },
    trash_auto_delete_hours: { effect: (value) => `Deleted files stay in the trash for ${text(value)} hours.` },
    registration_enabled: { page: 'login' },
    captcha_provider: { page: 'login', needs: filled('captcha_site_key', 'Shows once the captcha site key is set.') },
    captcha_site_key: {
        page: 'login',
        needs: {
            met: (values) => text(values.captcha_provider) !== 'none',
            note: 'Shows once a captcha provider is chosen.',
        },
    },
    side_console_enabled: { page: 'server' },
    side_console_label: { page: 'server', needs: SIDE_CONSOLE },
    side_console_position: { page: 'server', needs: SIDE_CONSOLE },
    side_console_width: { page: 'server', needs: SIDE_CONSOLE },
    side_console_default_open: { page: 'server', needs: SIDE_CONSOLE },
    side_console_hide_on_console: { page: 'console', needs: SIDE_CONSOLE },
};

/** The target of a setting; the 16 colours only choose the scheme they belong to. */
export function previewTarget(key: string): PreviewTarget {
    const colour = /^(dark|light)_/.exec(key)?.[1];
    if (colour === 'dark' || colour === 'light') return { scheme: colour };

    return PREVIEW_TARGETS[key] ?? {};
}

/** The page a section's tab opens with. */
export function initialPreviewPage(section: SectionId, tab: string): PreviewPage {
    if (section === 'announcements') return 'console';
    if (section === 'links') return 'server';
    const pages: Readonly<Record<string, PreviewPage>> = {
        'layout/console': 'console',
        'integrations/oauth': 'login',
        'integrations/billing': 'server',
        'integrations/seo': 'search',
        'system/console': 'console',
        'system/startup': 'startup',
        'system/files': 'files',
    };

    return pages[`${section}/${tab}`] ?? 'dashboard';
}

/** What to say beside the preview about a changed setting, or null when the page shows it all. */
export function previewNote(key: string, values: SettingValues): string | null {
    const { effect, needs } = previewTarget(key);
    if (effect !== undefined) return effect(values[key]);

    return needs === undefined || needs.met(values) ? null : needs.note;
}
