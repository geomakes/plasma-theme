import { readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';
import type { ExtensionSetupContext } from '@pterodactyl/sdk';
import AccountOAuthPage from './AccountOAuthPage';
import AccountSecurityPage from './AccountSecurityPage';
import theme from '../theme';

interface ManifestScreen {
    readonly id: string;
    readonly area: string;
    readonly path: string;
    readonly nav?: { readonly label?: string; readonly icon?: string; readonly order?: number };
}

const manifest = JSON.parse(readFileSync('extension.json', 'utf8')) as {
    readonly ui: { readonly screens: readonly ManifestScreen[] };
};

const accountScreens = manifest.ui.screens.filter((screen) => screen.area === 'account');
const CORE_ACCOUNT_PATHS = new Set(['', '/', 'api', 'ssh', 'activity']);

describe('account extension screens in extension.json', () => {
    test('declares Security and OAuth as account-area screens on their own routes', () => {
        expect(accountScreens).toEqual([
            {
                id: 'account-security',
                area: 'account',
                path: 'security',
                nav: { label: 'Security', icon: 'shield-check', order: 1 },
            },
            {
                id: 'account-oauth',
                area: 'account',
                path: 'oauth',
                nav: { label: 'OAuth', icon: 'link-2', order: 2 },
            },
        ]);
    });

    test('uses valid ids and paths that do not collide with the core account routes', () => {
        for (const screen of accountScreens) {
            expect(screen.id).toMatch(/^[a-z][a-z0-9-]{0,47}$/);
            expect(screen.path).toMatch(/^[a-z][a-z0-9-]*$/);
            expect(CORE_ACCOUNT_PATHS.has(screen.path)).toBe(false);
            expect(screen.nav?.label).toBeTruthy();
            expect(screen.nav?.icon).toMatch(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
        }
    });
});

describe('theme setup screen registration', () => {
    test('registers both account extension screens with importers of the page components', async () => {
        const register = vi.fn();
        const context = {
            meta: { id: 'plasma-theme' },
            config: {},
            views: { override: vi.fn() },
            slots: { register: vi.fn() },
            screens: { register },
            columns: { register: vi.fn() },
            forms: { extend: vi.fn() },
        } as unknown as ExtensionSetupContext;

        theme.setup?.(context);

        const registered = register.mock.calls.filter(
            ([id]) => id === 'account-security' || id === 'account-oauth'
        ) as [string, () => Promise<{ default: unknown }>][];
        expect(registered.map(([id]) => id)).toEqual(['account-security', 'account-oauth']);

        const security = await registered[0]![1]();
        const oauth = await registered[1]![1]();
        expect(security.default).toBe(AccountSecurityPage);
        expect(oauth.default).toBe(AccountOAuthPage);
        expect(document.documentElement.getAttribute('data-plasma-blur-ips')).not.toBeNull();
    });
});
