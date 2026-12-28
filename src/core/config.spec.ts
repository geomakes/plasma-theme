import { describe, expect, test } from 'vitest';
import {
    parseProviderConfig,
    readAuth,
    readBilling,
    readBranding,
    readRamUpgrade,
    readSideConsole,
    readTopbar,
} from './config';

/** What a signed-in user receives: every frontend key, as the panel's provider delivers it. */
const signedIn = {
    site_name: 'Nebula Hosting',
    copyright_text: 'Nebula © 2026',
    discord_invite_link: 'https://discord.gg/nebula',
    show_discord_navbar: true,
    show_email_navbar: true,
    support_link: 'mailto:help@nebula.test',
    show_topbar: false,
    billing_enabled: true,
    billing_platform: 'paymenter',
    billing_url: 'https://billing.nebula.test/',
    ram_upgrade_enabled: true,
    ram_upgrade_threshold: 90,
    ram_upgrade_title: 'Memory is nearly full',
    ram_upgrade_text: 'Upgrade to keep running.',
    ram_upgrade_link: '/store/upgrade',
    player_count_enabled: true,
    player_count_placement: 'stat_block',
    trash_enabled: false,
    trash_auto_delete_hours: 24,
    registration_enabled: true,
    captcha_provider: 'hcaptcha',
    captcha_site_key: 'site-key',
    side_console_enabled: true,
    side_console_label: 'Logs',
    side_console_position: 'left',
    side_console_width: 500,
    side_console_default_open: true,
    side_console_hide_on_console: false,
};

describe('parseProviderConfig', () => {
    test('keeps every valid value a signed-in user receives', () => {
        const config = parseProviderConfig(signedIn);

        expect(config).toMatchObject({ ...signedIn, billing_url: 'https://billing.nebula.test' });
        expect(Object.keys(config)).toHaveLength(28);
    });

    test('reads a guest config (public keys only) with defaults for the rest', () => {
        const config = parseProviderConfig({
            registration_enabled: true,
            captcha_provider: 'cloudflare_turnstile',
            captcha_site_key: '0x4AAA',
        });

        expect(readAuth(config)).toEqual({
            registrationEnabled: true,
            captcha: { provider: 'cloudflare_turnstile', siteKey: '0x4AAA' },
        });
        expect(readBranding(config)).toEqual({ siteName: null, copyrightText: null });
        expect(readTopbar(config)).toEqual({ visible: true, discordUrl: null, support: null });
        expect(config.trash_enabled).toBe(true);
        expect(config.side_console_width).toBe(380);
    });

    test('falls back per key on invalid values and never throws', () => {
        const config = parseProviderConfig({
            show_topbar: 'yes',
            billing_platform: 'stripe',
            captcha_provider: 'unknown',
            ram_upgrade_threshold: 'ninety',
            side_console_label: 'x'.repeat(40),
            discord_invite_link: 'javascript:alert(1)',
            support_link: 'http://insecure.test',
            ram_upgrade_link: '//evil.test',
            billing_url: 'http://billing.test',
        });

        expect(config.show_topbar).toBe(true);
        expect(config.billing_platform).toBe('whmcs');
        expect(config.captcha_provider).toBe('none');
        expect(config.ram_upgrade_threshold).toBe(85);
        expect(config.side_console_label).toBe('Console');
        expect(config.discord_invite_link).toBe('');
        expect(config.support_link).toBe('');
        expect(config.ram_upgrade_link).toBe('');
        expect(config.billing_url).toBe('');
        expect(parseProviderConfig(null)).toEqual(parseProviderConfig({}));
        expect(parseProviderConfig(['not', 'an', 'object'])).toEqual(parseProviderConfig({}));
    });

    test('clamps numbers to the provider ranges', () => {
        const low = parseProviderConfig({
            side_console_width: 100,
            ram_upgrade_threshold: 10,
            trash_auto_delete_hours: 0,
        });
        const high = parseProviderConfig({
            side_console_width: 9000,
            ram_upgrade_threshold: 150,
            trash_auto_delete_hours: 1e6,
        });

        expect([low.side_console_width, low.ram_upgrade_threshold, low.trash_auto_delete_hours]).toEqual([280, 50, 1]);
        expect([high.side_console_width, high.ram_upgrade_threshold, high.trash_auto_delete_hours]).toEqual([
            720, 100, 8760,
        ]);
    });
});

describe('derived readers', () => {
    const config = parseProviderConfig(signedIn);

    test('a null text reads as its default and a blank site name keeps the name of the panel', () => {
        expect(parseProviderConfig({ ram_upgrade_title: null }).ram_upgrade_title).toBe('Memory almost full');
        expect(readBranding(parseProviderConfig({ site_name: '  ' })).siteName).toBeNull();
        expect(readBranding(parseProviderConfig({ site_name: ' Nebula ' })).siteName).toBe('Nebula');
    });

    test('a support page is a web link, and the RAM alert keeps its configured link', () => {
        const web = parseProviderConfig({ support_link: 'https://help.nebula.test', ram_upgrade_link: '/store' });

        expect(readTopbar(web).support).toEqual({ href: 'https://help.nebula.test', kind: 'web' });
        expect(readTopbar(parseProviderConfig({ ...signedIn, show_email_navbar: false })).support).toBeNull();
        expect(readRamUpgrade(web).link).toBe('/store');
    });

    test('topbar links only when their toggle is on and the link is set', () => {
        expect(readTopbar(config)).toEqual({
            visible: false,
            discordUrl: 'https://discord.gg/nebula',
            support: { href: 'mailto:help@nebula.test', kind: 'email' },
        });
        expect(readTopbar(parseProviderConfig({ ...signedIn, show_discord_navbar: false })).discordUrl).toBeNull();
    });

    test('side console', () => {
        expect(readSideConsole(config)).toEqual({
            enabled: true,
            label: 'Logs',
            position: 'left',
            width: 500,
            defaultOpen: true,
            hideOnConsole: false,
        });
        expect(readSideConsole(parseProviderConfig({ side_console_label: '   ' })).label).toBe('Console');
    });

    test('billing needs a URL; RAM alert link null when unset; captcha needs a site key', () => {
        expect(readBilling(config)).toEqual({
            enabled: true,
            platform: 'paymenter',
            url: 'https://billing.nebula.test',
        });
        expect(readBilling(parseProviderConfig({ billing_enabled: true })).enabled).toBe(false);
        expect(readRamUpgrade(parseProviderConfig({ ram_upgrade_link: '' })).link).toBeNull();
        expect(
            readAuth(parseProviderConfig({ captcha_provider: 'hcaptcha', captcha_site_key: '' })).captcha
        ).toBeNull();
    });
});
