import { useMemo } from 'react';
import { z } from './zod';
import { useRawProviderConfig } from './configStore';
import { stripTrailingSlashes } from './paths';
import { isRecord } from './records';

/*
 * The provider settings the panel delivers to the browser as `setup({ config })`: the 28 frontend
 * settings of app/Settings/SettingDefinitions.php (secrets are never delivered). Signed-out visitors
 * receive only the public ones (`ExtensionPublicConfigKey` in theme-types.ts), so every key may be
 * absent; an absent or invalid value reads as the provider default, and a value out of range is
 * clamped as the provider's own normaliser does.
 */

const HTTPS_LINK = /^https:\/\/\S+$/;
const SUPPORT_LINK = /^(?:https:\/\/|mailto:)\S+$/;
const NAVIGABLE_LINK = /^(?:\/(?!\/)\S*|https?:\/\/\S+)$/;
const BILLING_URL = /^https:\/\/\S+$/;

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, Math.round(value)));
}

function textSetting(fallback: string, maxLength: number) {
    return z
        .string()
        .max(maxLength)
        .nullable()
        .transform((value) => value ?? fallback)
        .catch(fallback);
}

/** A link the provider only accepts in one shape; anything else reads as "not set" (''). */
function linkSetting(shape: RegExp) {
    return z
        .string()
        .nullable()
        .transform((value) => (value !== null && shape.test(value.trim()) ? value.trim() : ''))
        .catch('');
}

function toggleSetting(fallback: boolean) {
    return z.boolean().catch(fallback);
}

function numberSetting(fallback: number, min: number, max: number) {
    return z
        .number()
        .finite()
        .transform((value) => clamp(value, min, max))
        .catch(fallback);
}

function choiceSetting<const T extends readonly [string, ...string[]]>(options: T, fallback: T[number]) {
    return z.enum(options).catch(fallback);
}

export const CAPTCHA_PROVIDERS = ['none', 'cloudflare_turnstile', 'google_recaptcha', 'hcaptcha'] as const;
export type CaptchaProvider = (typeof CAPTCHA_PROVIDERS)[number];

export const providerConfigSchema = z.object({
    site_name: textSetting('', 100),
    /** null while unset or not delivered (signed-out visitors), so the footer renders nothing. */
    copyright_text: z
        .string()
        .max(200)
        .nullable()
        .transform((value) => (value === null || value.trim() === '' ? null : value))
        .catch(null),
    discord_invite_link: linkSetting(HTTPS_LINK),
    show_discord_navbar: toggleSetting(false),
    show_email_navbar: toggleSetting(true),
    support_link: linkSetting(SUPPORT_LINK),
    show_topbar: toggleSetting(true),
    billing_enabled: toggleSetting(false),
    billing_platform: choiceSetting(['whmcs', 'paymenter'], 'whmcs'),
    billing_url: linkSetting(BILLING_URL).transform((value) => stripTrailingSlashes(value)),
    ram_upgrade_enabled: toggleSetting(false),
    ram_upgrade_threshold: numberSetting(85, 50, 100),
    ram_upgrade_title: textSetting('Memory almost full', 100),
    ram_upgrade_text: textSetting(
        'This server is close to its memory limit. A larger plan keeps it running smoothly.',
        500
    ),
    ram_upgrade_link: linkSetting(NAVIGABLE_LINK),
    player_count_enabled: toggleSetting(false),
    player_count_placement: choiceSetting(['sidebar', 'stat_block', 'server_card'], 'sidebar'),
    trash_enabled: toggleSetting(true),
    trash_auto_delete_hours: numberSetting(168, 1, 8760),
    registration_enabled: toggleSetting(false),
    captcha_provider: choiceSetting(CAPTCHA_PROVIDERS, 'none'),
    captcha_site_key: textSetting('', 255).transform((value) => value.trim()),
    side_console_enabled: toggleSetting(true),
    side_console_label: textSetting('Console', 32),
    side_console_position: choiceSetting(['right', 'left'], 'right'),
    side_console_width: numberSetting(380, 280, 720),
    side_console_default_open: toggleSetting(false),
    side_console_hide_on_console: toggleSetting(true),
});

export type ProviderConfig = z.output<typeof providerConfigSchema>;

/** Never throws: a missing, malformed or partial config yields the provider defaults for what is unusable. */
export function parseProviderConfig(raw: unknown): ProviderConfig {
    return providerConfigSchema.parse(isRecord(raw) ? raw : {});
}

/** The parsed provider config; re-renders when setup or the editor publishes a new one. */
export function useProviderConfig(): ProviderConfig {
    const raw = useRawProviderConfig();

    return useMemo(() => parseProviderConfig(raw), [raw]);
}

export interface BrandingOptions {
    /** null keeps the panel's own name. */
    readonly siteName: string | null;
    readonly copyrightText: string | null;
}

export function readBranding(config: ProviderConfig): BrandingOptions {
    const siteName = config.site_name.trim();

    return { siteName: siteName === '' ? null : siteName, copyrightText: config.copyright_text };
}

export interface SupportLink {
    readonly href: string;
    readonly kind: 'email' | 'web';
}

export interface TopbarOptions {
    readonly visible: boolean;
    /** The Discord invite when its button is on and the link is set. */
    readonly discordUrl: string | null;
    /** The support page or address when its button is on and the link is set. */
    readonly support: SupportLink | null;
}

export function readTopbar(config: ProviderConfig): TopbarOptions {
    const supportHref = config.support_link;

    return {
        visible: config.show_topbar,
        discordUrl: config.show_discord_navbar && config.discord_invite_link !== '' ? config.discord_invite_link : null,
        support:
            config.show_email_navbar && supportHref !== ''
                ? { href: supportHref, kind: supportHref.startsWith('mailto:') ? 'email' : 'web' }
                : null,
    };
}

export interface BillingOptions {
    /** On only when enabled and a billing URL is set. */
    readonly enabled: boolean;
    readonly platform: ProviderConfig['billing_platform'];
    readonly url: string;
}

export function readBilling(config: ProviderConfig): BillingOptions {
    return {
        enabled: config.billing_enabled && config.billing_url !== '',
        platform: config.billing_platform,
        url: config.billing_url,
    };
}

export interface RamUpgradeOptions {
    readonly enabled: boolean;
    /** Percent of the memory limit, 50 to 100. */
    readonly threshold: number;
    readonly title: string;
    readonly text: string;
    /** A same-site path or an http(s) URL; null when unset. */
    readonly link: string | null;
}

export function readRamUpgrade(config: ProviderConfig): RamUpgradeOptions {
    return {
        enabled: config.ram_upgrade_enabled,
        threshold: config.ram_upgrade_threshold,
        title: config.ram_upgrade_title,
        text: config.ram_upgrade_text,
        link: config.ram_upgrade_link === '' ? null : config.ram_upgrade_link,
    };
}

export interface ServerPageOptions {
    readonly playerCount: { readonly enabled: boolean; readonly placement: ProviderConfig['player_count_placement'] };
    readonly trash: { readonly enabled: boolean; readonly autoDeleteHours: number };
}

export function readServerPages(config: ProviderConfig): ServerPageOptions {
    return {
        playerCount: { enabled: config.player_count_enabled, placement: config.player_count_placement },
        trash: { enabled: config.trash_enabled, autoDeleteHours: config.trash_auto_delete_hours },
    };
}

export interface CaptchaOptions {
    readonly provider: Exclude<CaptchaProvider, 'none'>;
    readonly siteKey: string;
}

export interface AuthOptions {
    readonly registrationEnabled: boolean;
    /** The Plasma captcha widget to render, or null when the provider is none or has no site key. */
    readonly captcha: CaptchaOptions | null;
}

export function readAuth(config: ProviderConfig): AuthOptions {
    const provider = config.captcha_provider;

    return {
        registrationEnabled: config.registration_enabled,
        captcha:
            provider !== 'none' && config.captcha_site_key !== ''
                ? { provider, siteKey: config.captcha_site_key }
                : null,
    };
}

export interface SideConsoleOptions {
    readonly enabled: boolean;
    readonly label: string;
    readonly position: ProviderConfig['side_console_position'];
    /** Pixels, clamped to 280–720. */
    readonly width: number;
    readonly defaultOpen: boolean;
    readonly hideOnConsole: boolean;
}

export function readSideConsole(config: ProviderConfig): SideConsoleOptions {
    const label = config.side_console_label.trim();

    return {
        enabled: config.side_console_enabled,
        label: label === '' ? 'Console' : label,
        position: config.side_console_position,
        width: clamp(config.side_console_width, 280, 720),
        defaultOpen: config.side_console_default_open,
        hideOnConsole: config.side_console_hide_on_console,
    };
}
