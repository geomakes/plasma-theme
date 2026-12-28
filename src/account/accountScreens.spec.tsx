import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ReactElement } from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { defineTheme } from '@pterodactyl/sdk/theme';
import {
    createExtensionTestHost,
    preloadTheme,
    renderWithTheme,
    type ExtensionTestHost,
    type RenderedView,
} from '@pterodactyl/sdk/testing';
import { setProviderConfig } from '../core/configStore';
import AccountOAuthPage from './AccountOAuthPage';
import AccountSecurityPage from './AccountSecurityPage';
import { accountViews } from './index';
import { resetTestLocale, setTestLocale } from './testI18n';
import type { OAuthIdentities } from './oauthApi';

vi.mock('../i18n', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../i18n')>();
    const { useTestT } = await import('./testI18n');

    return { ...actual, useT: useTestT };
});

const oauth = vi.hoisted(() => {
    const state: { data: OAuthIdentities | undefined; pending: boolean; error: boolean } = {
        data: undefined,
        pending: false,
        error: false,
    };

    return {
        state,
        unlink: vi.fn(async (_identityId: number): Promise<void> => {}),
        unlinkPending: false,
        refetch: vi.fn(),
    };
});

vi.mock('./oauthApi', async (importOriginal) => {
    const actual = await importOriginal<typeof import('./oauthApi')>();

    return {
        ...actual,
        useOAuthIdentities: () => ({
            data: oauth.state.data,
            isPending: oauth.state.pending,
            isError: oauth.state.error,
            refetch: oauth.refetch,
        }),
        useUnlinkOAuthIdentity: () => ({ mutateAsync: oauth.unlink, isPending: oauth.unlinkPending }),
    };
});

/** The navigation of these screens has its own tests; here it must not ask the panel for links. */
vi.mock('../shell/plasmaLinks', () => ({ usePlasmaLinks: () => [] }));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast,
}));

const COPYRIGHT = 'GMHost © 2025 - 2026';
const themes = [defineTheme({ views: accountViews })];

const DISCORD = {
    id: 2,
    name: 'Discord',
    provider_key: 'discord',
    provider_type: 'discord',
    icon: 'discord',
    button_colour: '#5865F2',
} as const;

const GOOGLE = {
    id: 3,
    name: 'Google',
    provider_key: 'google',
    provider_type: 'google',
    icon: 'google',
    button_colour: '#4285F4',
} as const;

function identities(overrides: Partial<OAuthIdentities> = {}): OAuthIdentities {
    return { data: [], providers: [], ...overrides };
}

let rendered: RenderedView | undefined;
const hosts: ExtensionTestHost[] = [];

/**
 * jsdom in this environment exposes no `window.localStorage` (Node's experimental global without
 * `--localstorage-file` shadows it), so the spec installs a real in-memory Storage: the privacy
 * preference reads and writes it like a browser.
 */
function installStorage(): void {
    const data = new Map<string, string>();
    const storage: Storage = {
        get length(): number {
            return data.size;
        },
        clear: () => data.clear(),
        getItem: (key: string) => data.get(key) ?? null,
        key: (index: number) => [...data.keys()][index] ?? null,
        removeItem: (key: string) => {
            data.delete(key);
        },
        setItem: (key: string, value: string) => {
            data.set(key, value);
        },
    };

    Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
}

/**
 * Mounts one extension screen the way the Panel mounts it: inside the extension host and the
 * theme's views, so `<View name='account.password' />` and the real card models run for real.
 */
async function mountScreen(element: ReactElement, path: string): Promise<void> {
    const host = createExtensionTestHost({ path });
    hosts.push(host);
    rendered = renderWithTheme(<host.Wrapper>{element}</host.Wrapper>, { themes });
    // The test host's memory router resolves the route on a microtask; wait for the page to paint.
    await screen.findByRole('heading', { level: 1 }, { timeout: 5000 });
}

beforeAll(async () => {
    await preloadTheme(themes);
}, 120_000);

beforeEach(() => {
    installStorage();
    resetTestLocale();
    setProviderConfig({ copyright_text: COPYRIGHT });
    window.history.replaceState({}, '', '/account');
    window.localStorage.removeItem('plasma_blur_ips');
    document.documentElement.removeAttribute('data-plasma-blur-ips');
    oauth.state = { data: identities(), pending: false, error: false };
    oauth.unlink.mockClear();
    toast.success.mockClear();
    toast.error.mockClear();
    oauth.refetch.mockClear();
    oauth.unlinkPending = false;
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    for (const host of hosts.splice(0)) host.dispose();
    resetTestLocale();
    setProviderConfig({});
    window.localStorage.removeItem('plasma_blur_ips');
    document.documentElement.removeAttribute('data-plasma-blur-ips');
    window.history.replaceState({}, '', '/');
});

describe('account-security screen', () => {
    test('draws the Stitch Security page with the password, two-step and privacy cards', async () => {
        await mountScreen(<AccountSecurityPage />, '/account/security');

        expect(screen.getByRole('heading', { level: 1, name: 'Security' })).not.toBeNull();
        expect(screen.getByText('Manage your password, two-step authentication and privacy')).not.toBeNull();
        expect(rendered?.container.querySelector('[data-plasma-account-page="security"]')).not.toBeNull();
        expect(rendered?.container.querySelector('[data-plasma-account-security]')).not.toBeNull();

        const nav = screen.getByRole('navigation', { name: 'Account sections' });
        const security = within(nav).getByRole('link', { name: 'Security' });
        expect(security.getAttribute('href')).toBe('/account/security');
        expect(security.getAttribute('aria-current')).toBe('page');
        expect(within(nav).getByRole('link', { name: 'Profile' }).getAttribute('href')).toBe('/account');
        expect(within(nav).getByRole('link', { name: 'Profile' }).getAttribute('aria-current')).toBeNull();
        expect(within(nav).getByRole('link', { name: 'OAuth' }).getAttribute('href')).toBe('/account/oauth');
        expect(within(nav).getByRole('link', { name: 'OAuth' }).getAttribute('aria-current')).toBeNull();
        expect(within(nav).getByRole('link', { name: 'API Keys' }).getAttribute('href')).toBe('/account/api');
        expect(within(nav).getByRole('link', { name: 'SSH Keys' }).getAttribute('href')).toBe('/account/ssh');
        expect(within(nav).getByRole('link', { name: 'Activity' }).getAttribute('href')).toBe('/account/activity');

        expect(screen.getByRole('heading', { level: 2, name: 'Change password' })).not.toBeNull();
        expect(screen.getByLabelText('Current password')).not.toBeNull();
        expect(screen.getByLabelText('New password')).not.toBeNull();
        expect(screen.getByLabelText('Confirm new password')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Update password' })).not.toBeNull();

        expect(screen.getByRole('heading', { level: 2, name: 'Two-step verification' })).not.toBeNull();
        expect(screen.getByText('Disabled')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Enable two-step' })).not.toBeNull();

        expect(screen.getByRole('heading', { level: 2, name: 'Privacy mode' })).not.toBeNull();
        expect(screen.getByRole('checkbox', { name: 'Enable privacy mode' })).toHaveProperty('checked', true);

        // The old in-page anchors and the OAuth content are gone from the Security page.
        expect(rendered?.container.querySelector('#security')).toBeNull();
        expect(rendered?.container.querySelector('#oauth')).toBeNull();
        expect(rendered?.container.querySelector('[data-plasma-oauth]')).toBeNull();
        expect(screen.queryByRole('heading', { name: 'OAuth connections' })).toBeNull();

        expect(screen.getByText(COPYRIGHT)).not.toBeNull();
        expect(document.title).toBe('Security');
    });

    test('speaks Spanish on the Security page', async () => {
        setTestLocale('es');
        await mountScreen(<AccountSecurityPage />, '/account/security');

        expect(screen.getByRole('heading', { level: 1, name: 'Seguridad' })).not.toBeNull();
        expect(screen.getByText('Gestiona tu contraseña, autenticación en dos pasos y privacidad')).not.toBeNull();
        const nav = screen.getByRole('navigation', { name: 'Secciones de cuenta' });
        expect(within(nav).getByRole('link', { name: 'Seguridad' }).getAttribute('href')).toBe('/account/security');
        expect(within(nav).getByRole('link', { name: 'Seguridad' }).getAttribute('aria-current')).toBe('page');
        expect(within(nav).getByRole('link', { name: 'OAuth' }).getAttribute('href')).toBe('/account/oauth');
        expect(screen.getByRole('heading', { level: 2, name: 'Cambiar contraseña' })).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Autenticación en dos pasos' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Activar dos pasos' })).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Modo de privacidad' })).not.toBeNull();
        expect(screen.getByRole('checkbox', { name: 'Activar el modo de privacidad' })).toHaveProperty('checked', true);
        expect(document.title).toBe('Seguridad');
    });

    test('toggles the real IP privacy preference from the privacy card', async () => {
        await mountScreen(<AccountSecurityPage />, '/account/security');
        const toggle = screen.getByRole('checkbox', { name: 'Enable privacy mode' });

        expect(toggle).toHaveProperty('checked', true);
        fireEvent.click(toggle);

        expect(toggle).toHaveProperty('checked', false);
        expect(document.documentElement.getAttribute('data-plasma-blur-ips')).toBe('false');
        expect(window.localStorage.getItem('plasma_blur_ips')).toBe('false');

        fireEvent.click(toggle);
        expect(toggle).toHaveProperty('checked', true);
        expect(document.documentElement.getAttribute('data-plasma-blur-ips')).toBe('true');
    });
});

describe('account-oauth screen', () => {
    test('draws the Stitch OAuth page with linked and available provider cards', async () => {
        await mountScreen(<AccountOAuthPage />, '/account/oauth');

        expect(screen.getByRole('heading', { level: 1, name: 'OAuth connections' })).not.toBeNull();
        expect(
            screen.getByText('Link external sign-in providers to this account or remove the ones you no longer use.')
        ).not.toBeNull();
        expect(rendered?.container.querySelector('[data-plasma-account-page="oauth"]')).not.toBeNull();
        expect(rendered?.container.querySelector('[data-plasma-oauth]')).not.toBeNull();

        const nav = screen.getByRole('navigation', { name: 'Account sections' });
        const oauthTab = within(nav).getByRole('link', { name: 'OAuth' });
        expect(oauthTab.getAttribute('href')).toBe('/account/oauth');
        expect(oauthTab.getAttribute('aria-current')).toBe('page');
        expect(within(nav).getByRole('link', { name: 'Profile' }).getAttribute('aria-current')).toBeNull();
        expect(within(nav).getByRole('link', { name: 'Security' }).getAttribute('href')).toBe('/account/security');
        expect(within(nav).getByRole('link', { name: 'Security' }).getAttribute('aria-current')).toBeNull();
        expect(within(nav).getByRole('link', { name: 'API Keys' }).getAttribute('href')).toBe('/account/api');
        expect(within(nav).getByRole('link', { name: 'SSH Keys' }).getAttribute('href')).toBe('/account/ssh');
        expect(within(nav).getByRole('link', { name: 'Activity' }).getAttribute('href')).toBe('/account/activity');

        expect(screen.getByRole('heading', { level: 2, name: 'Linked providers' })).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Available providers' })).not.toBeNull();
        expect(screen.getByText('No sign-in providers are linked to this account.')).not.toBeNull();
        expect(screen.getByText('There are no sign-in providers available.')).not.toBeNull();

        // The old in-page anchors and the Profile/Security content are gone from the OAuth page.
        expect(rendered?.container.querySelector('#oauth')).toBeNull();
        expect(rendered?.container.querySelector('#security')).toBeNull();
        expect(rendered?.container.querySelector('[data-plasma-account-security]')).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Profile settings' })).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Change password' })).toBeNull();

        expect(screen.getByText(COPYRIGHT)).not.toBeNull();
        expect(document.title).toBe('OAuth');
    });

    test('speaks Spanish on the OAuth page', async () => {
        setTestLocale('es');
        await mountScreen(<AccountOAuthPage />, '/account/oauth');

        expect(screen.getByRole('heading', { level: 1, name: 'Conexiones OAuth' })).not.toBeNull();
        expect(
            screen.getByText(
                'Vincula proveedores de inicio de sesión externos a esta cuenta o elimina los que ya no uses.'
            )
        ).not.toBeNull();
        const nav = screen.getByRole('navigation', { name: 'Secciones de cuenta' });
        expect(within(nav).getByRole('link', { name: 'OAuth' }).getAttribute('aria-current')).toBe('page');
        expect(within(nav).getByRole('link', { name: 'Seguridad' }).getAttribute('href')).toBe('/account/security');
        expect(screen.getByRole('heading', { level: 2, name: 'Proveedores vinculados' })).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Proveedores disponibles' })).not.toBeNull();
        expect(screen.getByText('No hay proveedores de inicio de sesión vinculados a esta cuenta.')).not.toBeNull();
        expect(screen.getByText('No hay proveedores de inicio de sesión disponibles.')).not.toBeNull();
        expect(document.title).toBe('OAuth');
    });

    test('lists linked providers, offers only unlinked providers and confirms before unlinking', async () => {
        oauth.state.data = identities({
            data: [
                {
                    id: 7,
                    provider: { ...DISCORD },
                    provider_email: 'alex@discord.test',
                    provider_name: 'Alex',
                    provider_avatar: null,
                    created_at: '2026-12-18T12:00:00+00:00',
                },
            ],
            providers: [{ ...DISCORD }, { ...GOOGLE }],
        });
        await mountScreen(<AccountOAuthPage />, '/account/oauth');

        const linked = rendered?.container.querySelector<HTMLElement>('[data-plasma-oauth-linked]');
        if (linked == null) throw new Error('No linked providers list');

        expect(within(linked).getByText('Discord')).not.toBeNull();
        expect(within(linked).getByText(/alex@discord\.test/)).not.toBeNull();

        const available = rendered?.container.querySelector<HTMLElement>('[data-plasma-oauth-available]');
        if (available == null) throw new Error('No available providers list');
        expect(within(available).getByText('Google')).not.toBeNull();
        expect(within(available).queryByText('Discord')).toBeNull();
        const link = within(available).getByRole('link', { name: 'Link Google to this account' });
        expect(link.getAttribute('href')).toBe('/plasma/oauth/google/link');

        fireEvent.click(within(linked).getByRole('button', { name: 'Unlink Discord from this account' }));
        expect(screen.getByText('Unlink Discord?')).not.toBeNull();
        expect(screen.getByText(/You will no longer be able to sign in to this account with Discord/)).not.toBeNull();
        expect(oauth.unlink).not.toHaveBeenCalled();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Unlink provider' }));
            await Promise.resolve();
        });

        expect(oauth.unlink).toHaveBeenCalledWith(7);
        expect(screen.queryByRole('button', { name: 'Unlink provider' })).toBeNull();
    });

    test('explains that no more providers are available when every provider is linked', async () => {
        oauth.state.data = identities({
            data: [
                {
                    id: 7,
                    provider: { ...DISCORD },
                    provider_email: null,
                    provider_name: null,
                    provider_avatar: null,
                    created_at: null,
                },
            ],
            providers: [{ ...DISCORD }],
        });
        await mountScreen(<AccountOAuthPage />, '/account/oauth');

        expect(screen.getByText('There are no more sign-in providers available.')).not.toBeNull();
        expect(screen.getByText('Discord')).not.toBeNull();
    });

    test('shows skeletons while loading and a retryable error when the request fails', async () => {
        oauth.state = { data: undefined, pending: true, error: false };
        await mountScreen(<AccountOAuthPage />, '/account/oauth');

        const loading = screen.getByRole('status', { name: 'Loading sign-in providers...' });
        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(screen.queryByText('No sign-in providers are linked to this account.')).toBeNull();

        oauth.state = { data: undefined, pending: false, error: true };
        await mountScreen(<AccountOAuthPage />, '/account/oauth');
        const alert = screen.getByRole('alert');
        expect(alert.textContent).toContain('The sign-in providers could not be loaded.');
        fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
        expect(oauth.refetch).toHaveBeenCalledTimes(1);
    });

    test('shows a dismissible notice for the link result and cleans the query from the URL', async () => {
        window.history.replaceState({}, '', '/account/oauth?oauth_linked=1');
        await mountScreen(<AccountOAuthPage />, '/account/oauth');

        const notice = screen.getByRole('status');
        expect(notice.textContent).toContain('Sign-in provider linked to your account.');
        expect(window.location.pathname).toBe('/account/oauth');
        expect(window.location.search).toBe('');

        fireEvent.click(within(notice).getByRole('button', { name: 'Dismiss' }));
        expect(screen.queryByText('Sign-in provider linked to your account.')).toBeNull();
    });

    test('translates the returned OAuth failure code, falling back to the generic message', async () => {
        window.history.replaceState({}, '', '/account/oauth?oauth_error=already_linked');
        await mountScreen(<AccountOAuthPage />, '/account/oauth');

        let alert = screen.getByRole('alert');
        expect(alert.textContent).toContain('This account is already linked to another profile from that provider.');
        expect(window.location.search).toBe('');

        window.history.replaceState({}, '', '/account/oauth?oauth_error=something-else');
        await mountScreen(<AccountOAuthPage />, '/account/oauth');
        alert = screen.getByRole('alert');
        expect(alert.textContent).toContain('The provider could not be linked. Try again.');
    });
});

describe('OAuth connections in detail', () => {
    type Identity = OAuthIdentities['data'][number];

    const identity = (overrides: Partial<Identity> = {}): Identity => ({
        id: 7,
        provider: { ...DISCORD },
        provider_email: 'alex@discord.test',
        provider_name: 'Alex',
        provider_avatar: null,
        created_at: null,
        ...overrides,
    });

    async function show(...linked: readonly Identity[]): Promise<void> {
        oauth.state.data = identities({ data: linked, providers: [{ ...DISCORD }] });
        await mountScreen(<AccountOAuthPage />, '/account/oauth');
    }

    const row = (id = 7) => {
        const element = rendered?.container.querySelector<HTMLElement>(`[data-plasma-oauth-identity="${id}"]`);
        if (element == null) throw new Error(`No identity ${id}`);

        return element;
    };

    async function unlink(): Promise<void> {
        fireEvent.click(within(row()).getByRole('button', { name: /^Unlink/ }));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Unlink provider' }));
        });
    }

    test('shows the picture of the profile, or the initials of the provider', async () => {
        await show(
            identity({ provider_avatar: 'https://cdn.discord.test/alex.png' }),
            identity({ id: 8, provider_avatar: '', provider: { ...GOOGLE, name: 'google  cloud run' } }),
            identity({ id: 9, provider: { ...GOOGLE, name: ' ' } })
        );

        const picture = row(7).querySelector('img')!;
        expect(picture.getAttribute('src')).toBe('https://cdn.discord.test/alex.png');
        expect(picture.getAttribute('referrerpolicy')).toBe('no-referrer');
        expect(row(8).querySelector('img')).toBeNull();
        expect(within(row(8)).getByText('GC')).not.toBeNull();
        expect(within(row(9)).getByText('?')).not.toBeNull();
    });

    test('uses the profile name without an email, and no details line without either', async () => {
        await show(
            identity({ provider_email: null }),
            identity({ id: 8, provider_email: null, provider_name: null }),
            identity({ id: 9, created_at: '2026-12-18T12:00:00+00:00' })
        );

        expect(within(row(7)).getByText('Alex')).not.toBeNull();
        expect(row(8).querySelectorAll('p')).toHaveLength(1);
        expect(within(row(9)).getByText(/^alex@discord\.test · Linked .*2026/)).not.toBeNull();
    });

    test('a removed provider can still be unlinked', async () => {
        await show(identity({ provider: null }));
        expect(within(row()).getByText('Unknown provider')).not.toBeNull();

        await unlink();
        expect(oauth.unlink).toHaveBeenCalledWith(7);
        expect(toast.success).toHaveBeenCalledWith('Unknown provider unlinked from this account.');
    });

    test('says when unlinking failed and closes the question', async () => {
        oauth.unlink.mockRejectedValueOnce(new Error('500'));
        await show(identity());

        await unlink();
        expect(toast.error).toHaveBeenCalledWith('The provider could not be unlinked. Try again.');
        expect(toast.success).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('Cancel keeps the provider linked', async () => {
        await show(identity());

        fireEvent.click(within(row()).getByRole('button', { name: 'Unlink Discord from this account' }));
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(oauth.unlink).not.toHaveBeenCalled();
    });

    test('the question cannot be left while the provider is being unlinked', async () => {
        oauth.unlinkPending = true;
        await show(identity());

        fireEvent.click(within(row()).getByRole('button', { name: 'Unlink Discord from this account' }));
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveProperty('disabled', true);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeNull();
    });
});
