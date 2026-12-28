import type { LucideIcon } from 'lucide-react';
import { CreditCard, Egg, KeyRound, LayoutGrid, ListTree, Megaphone, Palette, Settings } from 'lucide-react';
import type { ProviderConfig } from '../core/config';
import type { ThemeSettings } from '../theme-types';

/*
 * What the Theme Editor edits: the 8 tabs, the copy for every setting, the 11 colour presets and
 * the defaults each tab resets to. Pure data and pure helpers, so tabs, search and tests share one
 * source of truth. API shapes live in editorApi.ts; the forms built here are the editor's own.
 */

export type TabId = 'general' | 'site' | 'theme' | 'components' | 'oauth' | 'eggs' | 'announcements' | 'links';
export type SettingsTabId = Exclude<TabId, 'eggs' | 'announcements' | 'links'>;

export interface EditorTab {
    readonly id: TabId;
    readonly label: string;
    readonly subtitle: string;
    readonly icon: LucideIcon;
}

export const EDITOR_TABS: readonly EditorTab[] = [
    { id: 'general', label: 'General', subtitle: 'Branding, Discord and the top bar', icon: Settings },
    { id: 'site', label: 'Site', subtitle: 'Billing and the RAM upgrade alert', icon: CreditCard },
    { id: 'theme', label: 'Theme', subtitle: 'Colours, radius and typeface', icon: Palette },
    { id: 'components', label: 'Components', subtitle: 'Cards, docks, login and server widgets', icon: LayoutGrid },
    { id: 'oauth', label: 'OAuth', subtitle: 'Sign-in providers, registration and captcha', icon: KeyRound },
    { id: 'eggs', label: 'Eggs', subtitle: 'Server card backgrounds', icon: Egg },
    { id: 'announcements', label: 'Announcements', subtitle: 'Messages for your users', icon: Megaphone },
    { id: 'links', label: 'Links', subtitle: 'Navigation links and categories', icon: ListTree },
];

export function tabLabel(tab: TabId): string {
    return EDITOR_TABS.find((candidate) => candidate.id === tab)?.label ?? tab;
}

// ---------------------------------------------------------------------------------------------
// Provider settings: 28 frontend fields + 4 write-only secrets, the same keys as the Panel's
// extension settings form (app/Settings/SettingDefinitions.php). Values in the editor are kept
// as text for text and number fields and booleans for toggles; the payload builder converts them.
// ---------------------------------------------------------------------------------------------

export type SecretKey = 'billing_api_key' | 'billing_api_identifier' | 'billing_api_secret' | 'captcha_secret_key';
export type ProviderFieldKey = keyof ProviderConfig;
export type ProviderKey = ProviderFieldKey | SecretKey;
export type ProviderForm = Record<ProviderFieldKey, string | boolean>;
export type SecretForm = Record<SecretKey, string>;

export const SECRET_KEYS: readonly SecretKey[] = [
    'billing_api_key',
    'billing_api_identifier',
    'billing_api_secret',
    'captcha_secret_key',
];

/** The Panel masks a stored secret with eight asterisks in both settings endpoints. */
export const SECRET_MASK = '********';

export interface FieldCopy {
    readonly label: string;
    readonly help: string;
}

export const PROVIDER_COPY: Record<ProviderKey, FieldCopy> = {
    site_name: {
        label: 'Site name',
        help: 'Shown in the browser tab and the layout. Leave empty to keep the panel name.',
    },
    copyright_text: {
        label: 'Footer text',
        help: 'Shown in the page footer. Leave empty to hide the footer text.',
    },
    discord_invite_link: {
        label: 'Discord invite URL',
        help: 'An https:// invite link to your community server.',
    },
    show_discord_navbar: {
        label: 'Discord button in the top bar',
        help: 'Show a Discord link in the top bar when an invite URL is set.',
    },
    show_email_navbar: {
        label: 'Support button in the top bar',
        help: 'Show a Support link in the top bar when a support URL is set.',
    },
    support_link: {
        label: 'Support URL',
        help: 'An https:// page or a mailto: address used by the support button.',
    },
    show_topbar: {
        label: 'Show the top bar',
        help: 'Show the top navigation bar on panel pages.',
    },
    billing_enabled: {
        label: 'Billing card',
        help: 'Show server owners their plan and status in the server sidebar. Needs the Billing URL below.',
    },
    billing_platform: {
        label: 'Billing platform',
        help: 'The billing system that holds subscription details.',
    },
    billing_url: {
        label: 'Billing URL',
        help: 'Base https:// URL of the billing installation. Private and loopback addresses are refused.',
    },
    billing_api_key: {
        label: 'Paymenter API key',
        help: 'Bearer token for the Paymenter API. Used when the platform is Paymenter.',
    },
    billing_api_identifier: {
        label: 'WHMCS API identifier',
        help: 'API credential for WHMCS. Used when the platform is WHMCS.',
    },
    billing_api_secret: {
        label: 'WHMCS API secret',
        help: 'Grant it only the read actions GetClientsProducts and GetClientsDetails.',
    },
    ram_upgrade_enabled: {
        label: 'RAM upgrade alert',
        help: 'Suggest an upgrade when memory use passes the threshold.',
    },
    ram_upgrade_threshold: {
        label: 'Threshold (%)',
        help: 'Show the alert when memory use reaches this percentage of the limit. 50 to 100.',
    },
    ram_upgrade_title: {
        label: 'Alert title',
        help: 'Heading shown in the alert.',
    },
    ram_upgrade_text: {
        label: 'Alert text',
        help: 'The body copy of the alert.',
    },
    ram_upgrade_link: {
        label: 'Upgrade button link',
        help: 'A path on this site (/store) or an http(s) URL.',
    },
    player_count_enabled: {
        label: 'Player count',
        help: 'Show an online player count for game servers.',
    },
    player_count_placement: {
        label: 'Player count placement',
        help: 'Where the online player count appears on server pages and cards.',
    },
    trash_enabled: {
        label: 'File trash',
        help: 'Deleted files are moved to the trash folder on the server first.',
    },
    trash_auto_delete_hours: {
        label: 'Trash retention (hours)',
        help: 'Trashed files older than this are deleted permanently. 1 to 8760 hours.',
    },
    registration_enabled: {
        label: 'Public registration',
        help: 'Let visitors create an account from the sign-in page.',
    },
    captcha_provider: {
        label: 'Captcha provider',
        help: 'The captcha shown on sign-in and registration. Enforced when both keys are set.',
    },
    captcha_site_key: {
        label: 'Captcha site key',
        help: 'The public site key from the captcha provider.',
    },
    captcha_secret_key: {
        label: 'Captcha secret key',
        help: 'The private secret from the captcha provider. Stored encrypted and never shown again.',
    },
    side_console_enabled: {
        label: 'Side console',
        help: 'A slide-out console drawer on server pages.',
    },
    side_console_label: {
        label: 'Tab label',
        help: 'The name of the side console tab. Leave empty to use Console.',
    },
    side_console_position: {
        label: 'Screen edge',
        help: 'The edge of the screen the side console slides in from.',
    },
    side_console_width: {
        label: 'Width (px)',
        help: 'Width of the side console in pixels, 280 to 720.',
    },
    side_console_default_open: {
        label: 'Open by default',
        help: 'Open the side console when a server page loads.',
    },
    side_console_hide_on_console: {
        label: 'Hide on the console page',
        help: 'Keep the drawer closed on the console page, where the main terminal is already open.',
    },
};

export const PROVIDER_DEFAULTS: ProviderForm = {
    site_name: '',
    copyright_text: `Pterodactyl® © 2015 - ${new Date().getFullYear()}`,
    discord_invite_link: '',
    show_discord_navbar: false,
    show_email_navbar: true,
    support_link: '',
    show_topbar: true,
    billing_enabled: false,
    billing_platform: 'whmcs',
    billing_url: '',
    ram_upgrade_enabled: false,
    ram_upgrade_threshold: '85',
    ram_upgrade_title: 'Memory almost full',
    ram_upgrade_text: 'This server is close to its memory limit. A larger plan keeps it running smoothly.',
    ram_upgrade_link: '/store',
    player_count_enabled: false,
    player_count_placement: 'sidebar',
    trash_enabled: true,
    trash_auto_delete_hours: '168',
    registration_enabled: false,
    captcha_provider: 'none',
    captcha_site_key: '',
    side_console_enabled: true,
    side_console_label: 'Console',
    side_console_position: 'right',
    side_console_width: '380',
    side_console_default_open: false,
    side_console_hide_on_console: true,
};

/** Every provider setting handed to `form` is editable; values are text until the payload is built. */
export const PROVIDER_FORM_KEYS = Object.keys(PROVIDER_DEFAULTS) as ProviderFieldKey[];

const PROVIDER_FORM_KEY_SET: ReadonlySet<string> = new Set(PROVIDER_FORM_KEYS);

export function isProviderFormKey(key: string): key is ProviderFieldKey {
    return PROVIDER_FORM_KEY_SET.has(key);
}

export const PROVIDER_NUMBER_KEYS: readonly ProviderFieldKey[] = [
    'ram_upgrade_threshold',
    'trash_auto_delete_hours',
    'side_console_width',
];

const NUMBER_KEY_SET: ReadonlySet<string> = new Set(PROVIDER_NUMBER_KEYS);

export function isProviderNumber(key: ProviderFieldKey): boolean {
    return NUMBER_KEY_SET.has(key);
}

/** 11 colour settings are shared by the Theme and Components tabs; the rest belong to Theme. */
export const THEME_COLOUR_SUFFIXES = [
    'primary',
    'secondary',
    'neutral',
    'base',
    'muted',
    'inverted',
    'background',
    'background_secondary',
] as const;

export type ThemeColourSuffix = (typeof THEME_COLOUR_SUFFIXES)[number];
export type ThemeColourKey = `dark_${ThemeColourSuffix}` | `light_${ThemeColourSuffix}`;
export type ThemeKey = keyof ThemeSettings;
export type ThemeForm = Record<ThemeKey, string | number | boolean | null>;
export type ThemeColours = Record<ThemeColourKey, string>;

export type ThemeImageKey =
    | 'logo_dark'
    | 'logo_light'
    | 'favicon'
    | 'login_panel_bg_image'
    | 'auth_background_image'
    | 'home_background_image';

export const THEME_IMAGE_KEYS: readonly ThemeImageKey[] = [
    'logo_dark',
    'logo_light',
    'favicon',
    'login_panel_bg_image',
    'auth_background_image',
    'home_background_image',
];

const THEME_IMAGE_KEY_SET: ReadonlySet<string> = new Set(THEME_IMAGE_KEYS);

export function isThemeImageKey(key: string): key is ThemeImageKey {
    return THEME_IMAGE_KEY_SET.has(key);
}

export const THEME_COPY: Record<ThemeKey, FieldCopy> = {
    dark_primary: {
        label: 'Dark primary',
        help: 'Buttons, links, focus rings and the active nav in the dark scheme.',
    },
    dark_secondary: {
        label: 'Dark secondary',
        help: 'Quiet highlights and the second chart series in the dark scheme.',
    },
    dark_neutral: { label: 'Dark neutral', help: 'Borders and dividers in the dark scheme.' },
    dark_base: { label: 'Dark base text', help: 'Body text and headings in the dark scheme.' },
    dark_muted: { label: 'Dark muted text', help: 'Secondary text and helper copy in the dark scheme.' },
    dark_inverted: { label: 'Dark inverted', help: 'Text on primary and status fills in the dark scheme.' },
    dark_background: { label: 'Dark background', help: 'The page canvas in the dark scheme.' },
    dark_background_secondary: {
        label: 'Dark background alt',
        help: 'Cards, the sidebar and raised surfaces in the dark scheme.',
    },
    light_primary: {
        label: 'Light primary',
        help: 'Buttons, links, focus rings and the active nav in the light scheme.',
    },
    light_secondary: {
        label: 'Light secondary',
        help: 'Quiet highlights and the second chart series in the light scheme.',
    },
    light_neutral: { label: 'Light neutral', help: 'Borders and dividers in the light scheme.' },
    light_base: { label: 'Light base text', help: 'Body text and headings in the light scheme.' },
    light_muted: { label: 'Light muted text', help: 'Secondary text and helper copy in the light scheme.' },
    light_inverted: { label: 'Light inverted', help: 'Text on primary and status fills in the light scheme.' },
    light_background: { label: 'Light background', help: 'The page canvas in the light scheme.' },
    light_background_secondary: {
        label: 'Light background alt',
        help: 'Cards, the sidebar and raised surfaces in the light scheme.',
    },
    border_radius: {
        label: 'Border radius',
        help: 'Corner rounding for cards and controls, 0 to 24 px.',
    },
    font_family: {
        label: 'Font family',
        help: 'The interface and heading typeface. Every family is bundled with Plasma.',
    },
    logo_dark: {
        label: 'Dark mode logo',
        help: 'Shown in the dark scheme. Leave empty to reuse the light logo.',
    },
    logo_light: {
        label: 'Light mode logo',
        help: 'Shown in the light scheme. Leave empty to reuse the dark logo.',
    },
    favicon: {
        label: 'Favicon',
        help: 'The small icon on the browser tab. Leave empty to use your logo.',
    },
    server_card: {
        label: 'Server card layout',
        help: 'How each server appears on the dashboard.',
    },
    power_dock: {
        label: 'Power controls',
        help: 'Where Start, Restart, Stop and Kill live on server pages.',
    },
    stat_card: {
        label: 'Stat cards',
        help: 'How CPU, memory and disk statistics are laid out.',
    },
    sidebar_item_style: {
        label: 'Sidebar item style',
        help: 'The active and hover treatment of sidebar navigation rows.',
    },
    login_page: {
        label: 'Login page',
        help: 'The layout of the sign-in screen.',
    },
    login_panel_bg_type: {
        label: 'Login panel background',
        help: 'The art gallery you upload, or a two-colour gradient, behind the sign-in form.',
    },
    login_panel_bg_image: {
        label: 'Login panel image',
        help: 'One picture for the whole sign-in panel, instead of the gallery. Uploads immediately.',
    },
    login_panel_gradient_start: {
        label: 'Gradient start',
        help: 'The first colour of the sign-in panel gradient.',
    },
    login_panel_gradient_end: {
        label: 'Gradient end',
        help: 'The second colour of the sign-in panel gradient.',
    },
    shell_style: {
        label: 'Panel shell style',
        help: 'Where the navigation and power controls live: sidebar, top bar, floating rail or bottom dock.',
    },
    dashboard_grid: {
        label: 'Server card grid',
        help: 'How the server cards are laid out on the dashboard: stacked list, two columns or three.',
    },
    quick_actions_order: {
        label: 'Quick actions order',
        help: 'Comma separated order of the dashboard quick actions: support, billing, deploy, community.',
    },
    live_usage_position: {
        label: 'Live usage card position',
        help: 'Where the Live usage card sits on the console: right, below, above or terminal only.',
    },
    live_usage_graphs: {
        label: 'Live usage graphs',
        help: 'Comma separated graph series shown in Live usage: cpu, memory, network.',
    },
    stat_tiles: {
        label: '5-tile stat row',
        help: 'Show the five stat tiles (address, CPU, memory, disk, network) on the server pages.',
    },
    console_font_size: { label: 'Console font size', help: 'Font size of the terminal text, in pixels.' },
    auth_background_image: {
        label: 'Auth pages background',
        help: 'Background image of the sign-in and registration pages.',
    },
    auth_overlay_darkness: {
        label: 'Auth overlay darkness',
        help: 'Darkening overlay applied over the auth background, in percent.',
    },
    home_background_image: { label: 'Home page background', help: 'Background image of the dashboard.' },
    home_overlay_darkness: {
        label: 'Home overlay darkness',
        help: 'Darkening overlay applied over the home background, in percent.',
    },
    server_page_background: {
        label: 'Server page background',
        help: 'Solid surface or the egg banner image behind the server pages.',
    },
    console_prompt: { label: 'Console prompt', help: 'Prompt shown before the typed command in the console input.' },
    console_prelude: { label: 'Command prelude', help: 'Text sent before the command when the console runs it.' },
    console_prelude_color: { label: 'Prelude colour', help: 'Colour of the command prelude in the console.' },
    ignored_backup_paths: {
        label: 'Always ignored backup paths',
        help: 'One path per line, excluded from every backup.',
    },
    global_keybinds: { label: 'Enable global keybinds', help: 'Ctrl+K search and server power shortcuts.' },
    allow_startup_command: {
        label: 'Allow editing startup command',
        help: 'Let server owners edit the startup command.',
    },
    allow_startup_variables: {
        label: 'Allow editing startup variables',
        help: 'Let server owners edit the startup variables.',
    },
    allow_docker_image: {
        label: 'Allow changing Docker image',
        help: 'Let server owners change the Docker image from the Startup tab.',
    },
    file_manager: { label: 'File manager editor', help: 'Code editor used by the file manager.' },
    sftp_host_overrides: { label: 'SFTP host overrides', help: 'Lines of machine=host pairs used for SFTP addresses.' },
    language_switcher: { label: 'Enable user language switcher', help: 'Show the language switcher in the panel.' },
    seo_indexing: { label: 'Search engine indexing', help: 'Allow crawlers to index public pages.' },
    seo_meta_title: { label: 'Meta title', help: 'Title used for search engines and link previews.' },
    seo_meta_description: { label: 'Meta description', help: 'Description used for search engines and link previews.' },
};

export interface EditorOption {
    readonly value: string;
    readonly label: string;
    /** One sentence for radio cards and select hints where the label alone is not enough. */
    readonly description?: string;
}

export const BILLING_PLATFORM_OPTIONS: readonly EditorOption[] = [
    { value: 'whmcs', label: 'WHMCS' },
    { value: 'paymenter', label: 'Paymenter' },
];

export const CAPTCHA_PROVIDER_OPTIONS: readonly EditorOption[] = [
    { value: 'none', label: 'None' },
    { value: 'cloudflare_turnstile', label: 'Cloudflare Turnstile' },
    { value: 'google_recaptcha', label: 'Google reCAPTCHA v2' },
    { value: 'hcaptcha', label: 'hCaptcha' },
];

export const PLAYER_COUNT_OPTIONS: readonly EditorOption[] = [
    { value: 'sidebar', label: 'Sidebar', description: 'A quiet line under the server navigation.' },
    { value: 'stat_block', label: 'Stat block', description: 'A tile beside the resource statistics.' },
    { value: 'server_card', label: 'Server card', description: 'A count beside the server name.' },
];

export const SIDE_CONSOLE_POSITION_OPTIONS: readonly EditorOption[] = [
    { value: 'right', label: 'Right edge' },
    { value: 'left', label: 'Left edge' },
];

export const SERVER_CARD_OPTIONS: readonly EditorOption[] = [
    { value: 'default', label: 'Default', description: 'Art header, meters and a power row.' },
    { value: 'compact', label: 'Compact', description: 'A 64px row with inline percentages.' },
    { value: 'minimal', label: 'Minimal', description: 'A quiet list row with no art or meters.' },
    { value: 'detailed', label: 'Detailed', description: 'Adds description, uptime, network and quick links.' },
];

export const POWER_DOCK_OPTIONS: readonly EditorOption[] = [
    { value: 'sidebar', label: 'Sidebar', description: 'A compact 2x2 group in the server sidebar.' },
    { value: 'dock', label: 'Floating dock', description: 'A bottom-centre bar with icon buttons.' },
    { value: 'dock_labels', label: 'Dock with labels', description: 'A bottom-centre bar with icon and label.' },
    { value: 'topbar', label: 'Server header', description: 'Inline actions in the server header.' },
];

export const STAT_CARD_OPTIONS: readonly EditorOption[] = [
    { value: 'default', label: 'Default', description: 'Label above a large value.' },
    { value: 'centered', label: 'Centered', description: 'Icon above a centred label and value.' },
    { value: 'minimal', label: 'Minimal', description: 'Bare text in a divided row.' },
    { value: 'gradient', label: 'Gradient', description: 'A soft primary tint; no literal gradient.' },
    { value: 'split', label: 'Split', description: 'Value on the left, meter on the right.' },
];

export const SIDEBAR_ITEM_OPTIONS: readonly EditorOption[] = [
    { value: 'default', label: 'Default', description: 'Quiet accent surface and a primary bar.' },
    { value: 'solid', label: 'Solid fill', description: 'Primary fill with inverted text.' },
    { value: 'gradient', label: 'Tinted', description: 'Primary tint with a soft border.' },
    { value: 'gradient_no_border', label: 'Tinted, no border', description: 'Primary tint without the border.' },
    { value: 'normal_pills', label: 'Dot', description: 'Text-only rows with a small primary dot.' },
];

export const LOGIN_PAGE_OPTIONS: readonly EditorOption[] = [
    { value: 'centered', label: 'Centered card', description: 'A single card on the canvas.' },
    { value: 'minimal', label: 'Minimal', description: 'A bare form on the canvas.' },
    { value: 'split_left', label: 'Split left', description: 'Art panel on the left, form beside it.' },
    { value: 'split_card', label: 'Split card', description: 'One card holding art and the form.' },
];

export const LOGIN_PANEL_OPTIONS: readonly EditorOption[] = [
    { value: 'image', label: 'Art gallery', description: 'The pictures uploaded in the Login Art Gallery.' },
    { value: 'gradient', label: 'Gradient', description: 'A two-colour gradient from your palette.' },
];

export const FONT_OPTIONS_UI: readonly EditorOption[] = [
    { value: 'onest', label: 'Onest' },
    { value: 'inter', label: 'Inter' },
    { value: 'roboto', label: 'Roboto' },
    { value: 'open-sans', label: 'Open Sans' },
    { value: 'lato', label: 'Lato' },
    { value: 'montserrat', label: 'Montserrat' },
    { value: 'poppins', label: 'Poppins' },
    { value: 'source-sans', label: 'Source Sans' },
    { value: 'nunito', label: 'Nunito' },
    { value: 'raleway', label: 'Raleway' },
    { value: 'ubuntu', label: 'Ubuntu' },
    { value: 'dm-sans', label: 'DM Sans' },
    { value: 'plus-jakarta-sans', label: 'Plus Jakarta Sans' },
    { value: 'geist', label: 'Geist' },
];

// ---------------------------------------------------------------------------------------------
// Colour presets: 11 palettes. "Default" and "Dracula" are the same
// palette; every preset writes 16 colour values (dark + light) and nothing else.
// ---------------------------------------------------------------------------------------------

export type PresetId =
    | 'default'
    | 'midnight'
    | 'ocean'
    | 'forest'
    | 'rose'
    | 'amber'
    | 'slate'
    | 'crimson'
    | 'nord'
    | 'dracula'
    | 'monokai';

type PaletteTuple = readonly [string, string, string, string, string, string, string, string];

export interface PalettePreset {
    readonly id: PresetId;
    readonly label: string;
    /** primary, secondary, neutral, base, muted, inverted, background, background_secondary */
    readonly dark: PaletteTuple;
    readonly light: PaletteTuple;
}

export const PALETTE_PRESETS: readonly PalettePreset[] = [
    {
        id: 'default',
        label: 'Default',
        // The theme's own palette (extension.json defaults): deep obsidian &
        // crimson dark, and the same crimson deepened for white surfaces. The purple Dracula palette stays available as "Dracula".
        dark: ['#dc2626', '#7dd3fc', '#262b31', '#f3f4f6', '#9ca3af', '#ffffff', '#0b0d10', '#14171c'],
        light: ['#b31919', '#04628a', '#dfe2e7', '#14171c', '#565c67', '#ffffff', '#f5f6f8', '#ffffff'],
    },
    {
        id: 'midnight',
        label: 'Midnight',
        dark: ['#82cff7', '#c6b5dd', '#283244', '#e9edf4', '#a9b3c4', '#071821', '#09101e', '#111929'],
        light: ['#006387', '#65507d', '#d9e0ec', '#121927', '#535d6e', '#f9fcfe', '#f3f6fc', '#fdfdfe'],
    },
    {
        id: 'ocean',
        label: 'Ocean',
        dark: ['#5ed8e7', '#91cdb5', '#1f3540', '#e7eef2', '#a3b6c0', '#011a1d', '#03131b', '#091c25'],
        light: ['#046771', '#166a51', '#d5e2e9', '#0b1c24', '#4d5f69', '#f9fdfd', '#f1f7fa', '#fcfefe'],
    },
    {
        id: 'forest',
        label: 'Forest',
        dark: ['#92d89c', '#d8b982', '#27352d', '#e9eeeb', '#a9b6af', '#0b1a0d', '#08130d', '#101d16'],
        light: ['#206c33', '#755402', '#d9e2dd', '#111c16', '#536058', '#fafcfa', '#f3f7f4', '#fcfefd'],
    },
    {
        id: 'rose',
        label: 'Rose',
        dark: ['#fea8b7', '#e4b197', '#3b2d33', '#f1ebed', '#bcaeb4', '#221013', '#170d12', '#21151b'],
        light: ['#8d3c4f', '#824a2c', '#e6dde1', '#21161b', '#66585e', '#fefbfb', '#f9f4f6', '#fffdfe'],
    },
    {
        id: 'amber',
        label: 'Amber',
        dark: ['#f2b866', '#90cbc8', '#383029', '#efece9', '#b9b1ab', '#1f1303', '#150f0a', '#1f1812'],
        light: ['#7b5104', '#146866', '#e4deda', '#1e1813', '#625b54', '#fdfbf9', '#f8f5f3', '#fefdfc'],
    },
    {
        id: 'slate',
        label: 'Slate',
        dark: ['#adc8e0', '#cbbba1', '#2d3238', '#ebedef', '#aeb3b8', '#11171c', '#0d1115', '#161a1e'],
        light: ['#445e74', '#6a583a', '#dde0e3', '#161a1e', '#585d62', '#fafcfe', '#f4f6f8', '#fdfdfe'],
    },
    {
        id: 'crimson',
        label: 'Crimson',
        dark: ['#ffaba5', '#a6c1dd', '#3c2d2d', '#f1ebeb', '#bdafaf', '#240f0e', '#180d0d', '#221616'],
        light: ['#993333', '#3f5d7d', '#e7dddd', '#211616', '#665858', '#fefbfa', '#f9f4f4', '#fffdfd'],
    },
    {
        id: 'nord',
        label: 'Nord',
        dark: ['#8ad1e2', '#a5caa0', '#25333f', '#e8edf2', '#a8b4c0', '#09191c', '#07121a', '#0f1b25'],
        light: ['#0e6676', '#3c6738', '#d8e1e9', '#101b24', '#515e69', '#f9fcfd', '#f2f6fa', '#fdfdfe'],
    },
    {
        id: 'dracula',
        label: 'Dracula',
        dark: ['#bd93f9', '#8be9fd', '#44475a', '#f8f8f2', '#a8aec7', '#1e1f29', '#1e1f29', '#282a36'],
        light: ['#644ac9', '#036a96', '#e2dcc8', '#1f1f1f', '#5e5946', '#ffffff', '#fffbeb', '#ffffff'],
    },
    {
        id: 'monokai',
        label: 'Monokai',
        dark: ['#b5d26a', '#f0a3c4', '#33322a', '#ededea', '#b4b3ab', '#131806', '#12110b', '#1b1a13'],
        light: ['#506401', '#8d3862', '#e0e0da', '#1b1a13', '#5e5c55', '#fbfcf9', '#f6f6f3', '#fefdfc'],
    },
];

/** The 16 colour values a preset writes into the Theme form. */
export function presetColours(preset: PalettePreset): ThemeColours {
    const colours: Partial<ThemeColours> = {};

    THEME_COLOUR_SUFFIXES.forEach((suffix, index) => {
        colours[`dark_${suffix}`] = preset.dark[index] ?? '#000000';
        colours[`light_${suffix}`] = preset.light[index] ?? '#000000';
    });

    return colours as ThemeColours;
}

/** True when the draft's 16 colours equal the preset, so the Theme tab can mark it as applied. */
export function presetIsActive(theme: ThemeForm, preset: PalettePreset): boolean {
    return THEME_COLOUR_SUFFIXES.every((suffix) => {
        const colours = presetColours(preset);

        return (
            String(theme[`dark_${suffix}`]).toLowerCase() === colours[`dark_${suffix}`].toLowerCase() &&
            String(theme[`light_${suffix}`]).toLowerCase() === colours[`light_${suffix}`].toLowerCase()
        );
    });
}

/** Egg card images as documented by EggImageController: no SVG, at most 2048 KB. */
export const EGG_IMAGE_ACCEPT = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'] as const;
export const EGG_IMAGE_MAX_KILOBYTES = 2048;

// ---------------------------------------------------------------------------------------------
// Theme defaults. These mirror extension.json (the theme settings API also returns a `default`
// per setting and the Reset action prefers that value when it is present).
// ---------------------------------------------------------------------------------------------

export const DEFAULT_THEME_FORM: ThemeForm = {
    dark_primary: '#dc2626',
    dark_secondary: '#7dd3fc',
    dark_neutral: '#262b31',
    dark_base: '#f3f4f6',
    dark_muted: '#9ca3af',
    dark_inverted: '#ffffff',
    dark_background: '#0b0d10',
    dark_background_secondary: '#14171c',
    light_primary: '#b31919',
    light_secondary: '#04628a',
    light_neutral: '#dfe2e7',
    light_base: '#14171c',
    light_muted: '#565c67',
    light_inverted: '#ffffff',
    light_background: '#f5f6f8',
    light_background_secondary: '#ffffff',
    border_radius: 12,
    font_family: 'plus-jakarta-sans',
    logo_dark: null,
    logo_light: null,
    favicon: null,
    server_card: 'default',
    power_dock: 'sidebar',
    stat_card: 'default',
    sidebar_item_style: 'default',
    login_page: 'split_left',
    login_panel_bg_type: 'image',
    login_panel_bg_image: null,
    login_panel_gradient_start: '#dc2626',
    login_panel_gradient_end: '#0b0d10',
    shell_style: 'sidebar',
    dashboard_grid: 'two',
    quick_actions_order: 'support,billing,deploy,community',
    live_usage_position: 'right',
    live_usage_graphs: 'cpu,memory,network',
    stat_tiles: true,
    console_font_size: 13,
    auth_background_image: null,
    auth_overlay_darkness: 55,
    home_background_image: null,
    home_overlay_darkness: 35,
    server_page_background: 'solid',
    console_prompt: 'plasma@console~',
    console_prelude: 'say Welcome to Plasma Network',
    console_prelude_color: '#fbbf24',
    ignored_backup_paths: 'node_modules\ncache\nlogs/latest.log',
    global_keybinds: true,
    allow_startup_command: true,
    allow_startup_variables: true,
    allow_docker_image: true,
    file_manager: 'codemirror',
    sftp_host_overrides: '',
    language_switcher: false,
    seo_indexing: true,
    seo_meta_title: '',
    seo_meta_description: '',
};

export const THEME_KEYS = Object.keys(DEFAULT_THEME_FORM) as ThemeKey[];

const THEME_KEY_SET: ReadonlySet<string> = new Set(THEME_KEYS);

export function isThemeKey(key: string): key is ThemeKey {
    return THEME_KEY_SET.has(key);
}

/** Provider settings that belong to each settings tab (used for Reset to defaults). */
export const TAB_PROVIDER_KEYS: Record<SettingsTabId, readonly ProviderKey[]> = {
    general: [
        'site_name',
        'copyright_text',
        'discord_invite_link',
        'show_discord_navbar',
        'show_email_navbar',
        'support_link',
        'show_topbar',
    ],
    site: [
        'billing_enabled',
        'billing_platform',
        'billing_url',
        'billing_api_key',
        'billing_api_identifier',
        'billing_api_secret',
        'ram_upgrade_enabled',
        'ram_upgrade_threshold',
        'ram_upgrade_title',
        'ram_upgrade_text',
        'ram_upgrade_link',
    ],
    theme: [],
    components: [
        'player_count_enabled',
        'player_count_placement',
        'side_console_enabled',
        'side_console_label',
        'side_console_position',
        'side_console_width',
        'side_console_default_open',
        'side_console_hide_on_console',
        'ram_upgrade_enabled',
        'ram_upgrade_threshold',
        'ram_upgrade_title',
        'ram_upgrade_text',
        'ram_upgrade_link',
        'trash_enabled',
        'trash_auto_delete_hours',
    ],
    oauth: ['registration_enabled', 'captcha_provider', 'captcha_site_key', 'captcha_secret_key'],
};

// ---------------------------------------------------------------------------------------------
// Settings search: one index across every settings tab. The list tabs (Eggs, Announcements,
// Links) filter their own data lists; the settings tabs offer these results and jump to a field.
// ---------------------------------------------------------------------------------------------

export type SearchKey = ProviderKey | ThemeKey;

export interface SearchResult {
    readonly id: string;
    readonly key: SearchKey;
    readonly tab: SettingsTabId;
    readonly section: string;
    readonly tabTitle: string;
    readonly label: string;
    readonly help: string;
}

interface SearchSection {
    readonly tab: SettingsTabId;
    readonly section: string;
    readonly keys: readonly SearchKey[];
}

const SEARCH_SECTIONS: readonly SearchSection[] = [
    {
        tab: 'general',
        section: 'Branding',
        keys: ['site_name', 'logo_dark', 'logo_light', 'favicon', 'copyright_text'],
    },
    {
        tab: 'general',
        section: 'Discord integration',
        keys: ['discord_invite_link', 'show_discord_navbar'],
    },
    { tab: 'general', section: 'Navbar', keys: ['show_email_navbar', 'support_link', 'show_topbar'] },
    {
        tab: 'site',
        section: 'Billing integration',
        keys: [
            'billing_enabled',
            'billing_platform',
            'billing_url',
            'billing_api_key',
            'billing_api_identifier',
            'billing_api_secret',
        ],
    },
    {
        tab: 'site',
        section: 'RAM upgrade alert',
        keys: [
            'ram_upgrade_enabled',
            'ram_upgrade_threshold',
            'ram_upgrade_title',
            'ram_upgrade_text',
            'ram_upgrade_link',
        ],
    },
    {
        tab: 'theme',
        section: 'Dark palette',
        keys: THEME_COLOUR_SUFFIXES.map((suffix) => `dark_${suffix}` as const),
    },
    {
        tab: 'theme',
        section: 'Light palette',
        keys: THEME_COLOUR_SUFFIXES.map((suffix) => `light_${suffix}` as const),
    },
    { tab: 'theme', section: 'Shape and type', keys: ['border_radius', 'font_family'] },
    { tab: 'components', section: 'Server card', keys: ['server_card'] },
    { tab: 'components', section: 'Power controls', keys: ['power_dock'] },
    { tab: 'components', section: 'Stat cards', keys: ['stat_card'] },
    { tab: 'components', section: 'Sidebar item style', keys: ['sidebar_item_style'] },
    { tab: 'components', section: 'Player count', keys: ['player_count_enabled', 'player_count_placement'] },
    {
        tab: 'components',
        section: 'Login page',
        keys: [
            'login_page',
            'login_panel_bg_type',
            'login_panel_bg_image',
            'login_panel_gradient_start',
            'login_panel_gradient_end',
        ],
    },
    { tab: 'components', section: 'Trash can', keys: ['trash_enabled', 'trash_auto_delete_hours'] },
    {
        tab: 'components',
        section: 'Side console',
        keys: [
            'side_console_enabled',
            'side_console_label',
            'side_console_position',
            'side_console_width',
            'side_console_default_open',
            'side_console_hide_on_console',
        ],
    },
    {
        tab: 'components',
        section: 'Shell and grid',
        keys: ['shell_style', 'dashboard_grid', 'quick_actions_order', 'stat_tiles'],
    },
    {
        tab: 'components',
        section: 'Live usage',
        keys: ['live_usage_position', 'live_usage_graphs', 'console_font_size'],
    },
    {
        tab: 'theme',
        section: 'Backgrounds',
        keys: [
            'auth_background_image',
            'auth_overlay_darkness',
            'home_background_image',
            'home_overlay_darkness',
            'server_page_background',
        ],
    },
    {
        tab: 'components',
        section: 'Console rules',
        keys: ['console_prompt', 'console_prelude', 'console_prelude_color', 'global_keybinds', 'ignored_backup_paths'],
    },
    { tab: 'components', section: 'Startup permissions', keys: ['allow_startup_variables', 'allow_docker_image'] },
    { tab: 'components', section: 'Files and SFTP', keys: ['file_manager', 'sftp_host_overrides'] },
    { tab: 'components', section: 'Languages', keys: ['language_switcher'] },
    { tab: 'site', section: 'Search visibility', keys: ['seo_indexing', 'seo_meta_title', 'seo_meta_description'] },
    { tab: 'oauth', section: 'Public registration', keys: ['registration_enabled'] },
    {
        tab: 'oauth',
        section: 'Captcha',
        keys: ['captcha_provider', 'captcha_site_key', 'captcha_secret_key'],
    },
];

/** Join the copy maps once for the search index. */
export const SEARCH_COPY: Record<SearchKey, FieldCopy> = { ...PROVIDER_COPY, ...THEME_COPY };

/** The searchable settings, in tab and section order. Built once from SEARCH_SECTIONS. */
export const SEARCH_INDEX: readonly SearchResult[] = SEARCH_SECTIONS.flatMap((section) =>
    section.keys.map((key) => {
        const copy = SEARCH_COPY[key];

        return {
            id: `${section.tab}:${section.section}:${key}`,
            key,
            tab: section.tab,
            section: section.section,
            tabTitle: tabLabel(section.tab),
            label: copy.label,
            help: copy.help,
        };
    })
);

/**
 * Settings whose label, help, key, section or tab contain every whitespace-separated token.
 * Synchronous and pure so the search box and its tests use the same rule.
 */
export function searchSettings(term: string): readonly SearchResult[] {
    const tokens = term
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter((token) => token !== '');
    if (tokens.length === 0) return [];

    return SEARCH_INDEX.filter((entry) => {
        const haystack = `${entry.label} ${entry.help} ${entry.key} ${entry.section} ${entry.tabTitle}`.toLowerCase();

        return tokens.every((token) => haystack.includes(token));
    });
}

/** Stable DOM id of a field wrapper, so a search result can focus and scroll to its owner. */
export function fieldElementId(key: string): string {
    return `plasma-editor-field-${key}`;
}
