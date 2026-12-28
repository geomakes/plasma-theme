import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { defineTheme, type ThemeViews, type ViewProps } from '@pterodactyl/sdk/theme';
import {
    createExtensionTestHost,
    preloadTheme,
    renderView,
    type ExtensionTestHost,
    type RenderedView,
} from '@pterodactyl/sdk/testing';
import { setProviderConfig } from '../core/configStore';
import { plasmaLinksResponseSchema, type PlasmaLink } from '../core/navModel';
import { AccountSubNav } from './AccountSubNav';
import { accountViews } from './index';
import { resetTestLocale, setTestLocale } from './testI18n';

vi.mock('../i18n', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../i18n')>();
    const { useTestT } = await import('./testI18n');

    return { ...actual, useT: useTestT };
});

/** The administrator's links: without this the navigation asks the panel for them. */
const plasma = vi.hoisted((): { links: readonly PlasmaLink[] } => ({ links: [] }));

vi.mock('../shell/plasmaLinks', () => ({ usePlasmaLinks: () => plasma.links }));

const COPYRIGHT = 'GMHost © 2025 - 2026';

const themes = [defineTheme({ views: accountViews })];

function ActivityLogStub({ scope, model }: ViewProps<'activity.log'>) {
    return <div data-testid='activity-log-stub' data-scope={scope} data-model-scope={model.scope} />;
}

const activityThemes = [
    defineTheme({ views: { ...accountViews, 'activity.log': ActivityLogStub } satisfies ThemeViews }),
];

let rendered: RenderedView | undefined;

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

beforeAll(async () => {
    await Promise.all([preloadTheme(themes), preloadTheme(activityThemes)]);
}, 120_000);

beforeEach(() => {
    installStorage();
    resetTestLocale();
    setProviderConfig({ copyright_text: COPYRIGHT });
    window.history.replaceState({}, '', '/account');
    window.localStorage.removeItem('plasma_blur_ips');
    document.documentElement.removeAttribute('data-plasma-blur-ips');
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
    setProviderConfig({});
    window.localStorage.removeItem('plasma_blur_ips');
    document.documentElement.removeAttribute('data-plasma-blur-ips');
    Reflect.deleteProperty(window, 'SiteConfiguration');
    window.history.replaceState({}, '', '/');
});

describe('page.account.overview', () => {
    test('draws the Stitch profile screen only, with links to the Security and OAuth pages', () => {
        rendered = renderView('page.account.overview', { themes, fixture: 'default' });

        expect(screen.getByRole('heading', { level: 1, name: 'Profile settings' })).not.toBeNull();
        expect(screen.getByText('Update your account settings and preferences')).not.toBeNull();

        const nav = screen.getByRole('navigation', { name: 'Account sections' });
        const profile = within(nav).getByRole('link', { name: 'Profile' });
        expect(profile.getAttribute('aria-current')).toBe('page');
        expect(profile.getAttribute('href')).toBe('/account');
        expect(within(nav).getByRole('link', { name: 'Security' }).getAttribute('href')).toBe('/account/security');
        expect(within(nav).getByRole('link', { name: 'OAuth' }).getAttribute('href')).toBe('/account/oauth');
        expect(within(nav).getByRole('link', { name: 'API Keys' }).getAttribute('href')).toBe('/account/api');
        expect(within(nav).getByRole('link', { name: 'SSH Keys' }).getAttribute('href')).toBe('/account/ssh');
        expect(within(nav).getByRole('link', { name: 'Activity' }).getAttribute('href')).toBe('/account/activity');
        expect(within(nav).getByRole('link', { name: 'Security' }).getAttribute('aria-current')).toBeNull();
        expect(within(nav).getByRole('link', { name: 'OAuth' }).getAttribute('aria-current')).toBeNull();

        // `default` fixture: the panel does not allow custom avatars.
        expect(screen.queryByRole('heading', { name: 'Profile photo' })).toBeNull();

        expect(screen.getByRole('heading', { level: 2, name: 'Email address' })).not.toBeNull();
        expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveProperty('value', 'alex@example.test');
        expect(screen.getByLabelText('Confirm password')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Update email' })).toHaveProperty('disabled', false);

        expect(screen.getByRole('heading', { level: 2, name: 'Appearance' })).not.toBeNull();

        // Security and OAuth are their own pages now; no sections or hash anchors remain here.
        expect(rendered.container.querySelector('#security')).toBeNull();
        expect(rendered.container.querySelector('#oauth')).toBeNull();
        expect(rendered.container.querySelector('[data-plasma-account-security]')).toBeNull();
        expect(rendered.container.querySelector('[data-plasma-oauth]')).toBeNull();
        expect(rendered.container.querySelector('a[href*="#security"], a[href*="#oauth"]')).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Security' })).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Change password' })).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Two-step verification' })).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Privacy mode' })).toBeNull();
        expect(screen.queryByRole('heading', { name: 'OAuth connections' })).toBeNull();
        expect(screen.queryByText('No sign-in providers are linked to this account.')).toBeNull();

        expect(screen.getByText(COPYRIGHT)).not.toBeNull();
        expect(document.title).toBe('Account Overview');
    });

    test('keeps both overview slots around the content', () => {
        rendered = renderView('page.account.overview', {
            themes,
            fixture: 'default',
            slots: {
                'account.overview.before': () => <span data-testid='before-slot'>overview-before</span>,
                'account.overview.after': () => <span data-testid='after-slot'>overview-after</span>,
            },
        });

        expect(screen.getByTestId('before-slot')).not.toBeNull();
        expect(screen.getByTestId('after-slot')).not.toBeNull();
    });

    test('shows the profile photo card only when the panel allows avatars', () => {
        rendered = renderView('page.account.overview', { themes, fixture: 'avatars' });

        expect(screen.getByRole('heading', { level: 2, name: 'Profile photo' })).not.toBeNull();
        expect(
            screen.getByText('PNG, JPEG, SVG, WebP, AVIF and ICO images up to 10 MiB are supported.')
        ).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Upload avatar' })).toHaveProperty('disabled', false);
        expect(screen.getByRole('button', { name: 'Remove avatar' })).toHaveProperty('disabled', true);
        const file = screen.getByLabelText('Avatar file');
        expect(file.getAttribute('type')).toBe('file');
        expect(file.getAttribute('accept')).toContain('image/png');
    });

    test('warns and links to Security when two-step verification is required', () => {
        rendered = renderView('page.account.overview', { themes, fixture: 'twoFactorRequired' });

        const alert = screen.getByRole('alert');
        expect(alert.textContent).toContain('Two-step verification required');
        expect(alert.textContent).toContain(
            'Your account must have two-step verification enabled before you can continue.'
        );
        const link = within(alert).getByRole('link', { name: 'Set up two-step verification' });
        expect(link.getAttribute('href')).toBe('/account/security');
    });

    test('speaks Spanish when the panel locale is es', () => {
        setTestLocale('es');
        rendered = renderView('page.account.overview', { themes, fixture: 'avatars' });

        expect(screen.getByRole('heading', { level: 1, name: 'Ajustes del perfil' })).not.toBeNull();
        expect(screen.getByRole('navigation', { name: 'Secciones de cuenta' })).not.toBeNull();
        expect(screen.getByRole('link', { name: 'Seguridad' }).getAttribute('href')).toBe('/account/security');
        expect(screen.getByRole('link', { name: 'OAuth' }).getAttribute('href')).toBe('/account/oauth');
        expect(screen.getByRole('heading', { level: 2, name: 'Foto de perfil' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Subir avatar' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Quitar avatar' })).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Dirección de correo' })).not.toBeNull();
        expect(screen.getByLabelText('Confirmar contraseña')).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Apariencia' })).not.toBeNull();
        expect(screen.queryByRole('heading', { name: 'Seguridad' })).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Conexiones OAuth' })).toBeNull();
        expect(screen.queryByText('No hay proveedores de inicio de sesión vinculados a esta cuenta.')).toBeNull();
        expect(document.title).toBe('Resumen de la cuenta');
    });

    test('switches the real theme scheme from the appearance card', () => {
        Reflect.set(window, 'SiteConfiguration', {
            theme: {
                id: 'plasma-theme',
                chain: [],
                settings: {},
                scheme: 'dark',
                schemes: ['dark', 'light'],
                safeMode: false,
                preview: false,
            },
        });
        rendered = renderView('page.account.overview', { themes, fixture: 'default' });

        const dark = screen.getByRole('radio', { name: 'Dark' });
        const light = screen.getByRole('radio', { name: 'Light' });
        expect(dark).toHaveProperty('checked', true);

        fireEvent.click(light);

        expect(light).toHaveProperty('checked', true);
        expect(document.documentElement.classList.contains('light')).toBe(true);
        expect(document.cookie).toContain('pterodactyl_scheme=light');
        expect(screen.getByRole('radio', { name: 'System' })).not.toBeNull();
    });
});

describe('page.account.api', () => {
    test('draws the Stitch API keys screen with the create form and the live key list', () => {
        rendered = renderView('page.account.api', { themes, fixture: 'default' });

        expect(screen.getByRole('heading', { level: 1, name: 'API credentials' })).not.toBeNull();
        expect(screen.getByText('Create and manage API keys for programmatic access to your account')).not.toBeNull();
        expect(screen.getByRole('link', { name: 'API Keys' }).getAttribute('aria-current')).toBe('page');

        expect(screen.getByRole('heading', { level: 2, name: 'Create API key' })).not.toBeNull();
        expect(screen.getByLabelText('Description')).not.toBeNull();
        expect(screen.getByLabelText('Allowed IPs').getAttribute('placeholder')).toBe('192.168.1.10\n10.0.0.0/24');
        expect(screen.getByText('A description of this API key.')).not.toBeNull();
        expect(
            screen.getByText('Leave blank to allow any IP; otherwise, enter each address on a new line.')
        ).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Create API key' })).not.toBeNull();

        expect(screen.getByRole('heading', { level: 2, name: 'API keys' })).not.toBeNull();
        expect(rendered.container.querySelector('[data-plasma-api-count]')?.textContent).toBe('2 active');
        expect(screen.getByText('Deploy script')).not.toBeNull();
        expect(screen.getByText('ptlc_7hX2kQ9vLm')).not.toBeNull();
        expect(screen.getByText('Allowed IPs: 203.0.113.10')).not.toBeNull();
        expect(screen.getByText('Allowed IPs: Any IP')).not.toBeNull();
        expect(screen.getByText('Never used')).not.toBeNull();
        expect(screen.getAllByRole('button', { name: /^Delete API key / })).toHaveLength(2);
        expect(screen.getByText(COPYRIGHT)).not.toBeNull();
        expect(document.title).toBe('API Keys');
    });

    test('speaks Spanish on the API keys screen', () => {
        setTestLocale('es');
        rendered = renderView('page.account.api', { themes, fixture: 'default' });

        expect(screen.getByRole('heading', { level: 1, name: 'Credenciales de la API' })).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Crear clave de API' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Crear clave de API' })).not.toBeNull();
        expect(screen.getByLabelText('Descripción')).not.toBeNull();
        expect(screen.getByLabelText('IPs permitidas')).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Claves de API' })).not.toBeNull();
        expect(rendered.container.querySelector('[data-plasma-api-count]')?.textContent).toBe('2 activas');
        expect(screen.getByText('IPs permitidas: Cualquier IP')).not.toBeNull();
        expect(screen.getByText('Nunca usada')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Eliminar la clave de API Deploy script' })).not.toBeNull();
        expect(document.title).toBe('Claves de API');
    });

    test('shows two card skeletons while loading and a retryable error on failure', () => {
        rendered = renderView('page.account.api', { themes, model: { loading: true, error: null, retry: vi.fn() } });

        const status = screen.getByRole('status', { name: 'Loading API credentials...' });
        expect(status.getAttribute('aria-busy')).toBe('true');
        expect(rendered.container.querySelectorAll('[data-plasma-skeleton-card]')).toHaveLength(2);
        expect(screen.queryByRole('heading', { name: 'Create API key' })).toBeNull();

        const retry = vi.fn();
        rendered = renderView('page.account.api', {
            themes,
            model: { loading: false, error: 'Request failed with status code 500.', retry },
        });
        const alert = screen.getByRole('alert');
        expect(alert.textContent).toContain('Request failed with status code 500.');
        fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledTimes(1);
    });
});

describe('page.account.ssh', () => {
    test('draws the Stitch SSH keys screen with the create form and the live key list', () => {
        rendered = renderView('page.account.ssh', { themes, fixture: 'default' });

        expect(screen.getByRole('heading', { level: 1, name: 'SSH keys' })).not.toBeNull();
        expect(screen.getByText('Manage SSH keys for secure SFTP access to your servers')).not.toBeNull();
        expect(screen.getByRole('link', { name: 'SSH Keys' }).getAttribute('aria-current')).toBe('page');

        expect(screen.getByRole('heading', { level: 2, name: 'Add SSH key' })).not.toBeNull();
        expect(screen.getByLabelText('SSH key name')).not.toBeNull();
        expect(screen.getByLabelText('Public key')).not.toBeNull();
        expect(screen.getByText('Enter your public SSH key.')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Save' })).not.toBeNull();

        expect(screen.getByRole('heading', { level: 2, name: 'SSH keys' })).not.toBeNull();
        expect(rendered.container.querySelector('[data-plasma-ssh-count]')?.textContent).toBe('2 saved');
        expect(screen.getByText('Laptop')).not.toBeNull();
        expect(screen.getByText('SHA256:W1kFq9n8Zt2c6Vb0RkM5yXo3sLe7uPj4hAdGiQ')).not.toBeNull();
        expect(screen.getByText('Build server')).not.toBeNull();
        expect(screen.getAllByRole('button', { name: /^Delete SSH key / })).toHaveLength(2);
        expect(screen.getAllByRole('button', { name: 'Copy SSH fingerprint' })).toHaveLength(2);
        expect(screen.getByText(COPYRIGHT)).not.toBeNull();
        expect(document.title).toBe('SSH Keys');
    });

    test('speaks Spanish on the SSH keys screen', () => {
        setTestLocale('es');
        rendered = renderView('page.account.ssh', { themes, fixture: 'default' });

        expect(screen.getByRole('heading', { level: 1, name: 'Claves SSH' })).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Añadir clave SSH' })).not.toBeNull();
        expect(screen.getByLabelText('Nombre de la clave SSH')).not.toBeNull();
        expect(screen.getByLabelText('Clave pública')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Guardar' })).not.toBeNull();
        expect(rendered.container.querySelector('[data-plasma-ssh-count]')?.textContent).toBe('2 registradas');
        expect(screen.getByRole('button', { name: 'Eliminar la clave SSH Laptop' })).not.toBeNull();
        expect(document.title).toBe('Claves SSH');
    });

    test('shows two card skeletons while loading and a retryable error on failure', () => {
        rendered = renderView('page.account.ssh', { themes, model: { loading: true, error: null, retry: vi.fn() } });

        const status = screen.getByRole('status', { name: 'Loading SSH keys...' });
        expect(status.getAttribute('aria-busy')).toBe('true');
        expect(rendered.container.querySelectorAll('[data-plasma-skeleton-card]')).toHaveLength(2);
        expect(screen.queryByRole('heading', { name: 'Add SSH key' })).toBeNull();

        const retry = vi.fn();
        rendered = renderView('page.account.ssh', {
            themes,
            model: { loading: false, error: 'Request failed with status code 500.', retry },
        });
        const alert = screen.getByRole('alert');
        expect(alert.textContent).toContain('Request failed with status code 500.');
        fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledTimes(1);
    });
});

describe('page.account.activity', () => {
    test('draws the Stitch activity page chrome and mounts activity.log for the account scope', () => {
        rendered = renderView('page.account.activity', { themes: activityThemes, fixture: 'default' });

        expect(screen.getByRole('heading', { level: 1, name: 'Activity log' })).not.toBeNull();
        expect(screen.getByText('Review recent activity and the sign-in history of your account')).not.toBeNull();
        expect(screen.getByRole('link', { name: 'Activity' }).getAttribute('aria-current')).toBe('page');

        const log = screen.getByTestId('activity-log-stub');
        expect(log.getAttribute('data-scope')).toBe('account');
        expect(log.getAttribute('data-model-scope')).toBe('account');
        expect(screen.getByText(COPYRIGHT)).not.toBeNull();
        expect(document.title).toBe('Activity');
    });

    test('speaks Spanish on the activity page', () => {
        setTestLocale('es');
        rendered = renderView('page.account.activity', { themes: activityThemes, fixture: 'default' });

        expect(screen.getByRole('heading', { level: 1, name: 'Registro de actividad' })).not.toBeNull();
        expect(
            screen.getByText('Consulta la actividad reciente y el historial de inicios de sesión de tu cuenta')
        ).not.toBeNull();
        expect(screen.getByRole('link', { name: 'Actividad' }).getAttribute('aria-current')).toBe('page');
        expect(document.title).toBe('Actividad');
    });
});

describe('the account navigation with links of the administrator', () => {
    let host: ExtensionTestHost | undefined;
    let mounted: ReturnType<typeof render> | undefined;

    afterEach(() => {
        mounted?.unmount();
        host?.dispose();
        plasma.links = [];
    });

    async function show(links: readonly Record<string, unknown>[]): Promise<HTMLElement> {
        plasma.links = plasmaLinksResponseSchema.parse({
            links: links.map((link, index) => ({ id: index + 1, scope: 'account', order: index, ...link })),
        }).links;
        host = createExtensionTestHost({ path: '/account' });
        mounted = render(
            <host.Wrapper>
                <AccountSubNav active='profile' />
            </host.Wrapper>
        );

        return screen.findByRole('navigation');
    }

    const link = (nav: HTMLElement, name: string) => within(nav).getByRole('link', { name });

    test('an external link opens apart and cannot reach the panel', async () => {
        const nav = await show([{ label: 'Invoices', url: 'https://billing.example.test/', icon: 'credit-card' }]);

        const invoices = link(nav, 'Invoices');
        expect(invoices.getAttribute('href')).toBe('https://billing.example.test/');
        expect(invoices.getAttribute('target')).toBe('_blank');
        expect(invoices.getAttribute('rel')).toBe('noopener noreferrer');
        await waitFor(() => expect(invoices.querySelector('svg')?.getAttribute('class')).toContain('credit-card'));
        expect(invoices.getAttribute('aria-current')).toBeNull();
    });

    test('a link into the panel stays in the same tab unless it is set to open apart', async () => {
        const nav = await show([
            { label: 'Servers', url: '/' },
            { label: 'Help', url: '/docs/help', new_tab: true },
        ]);

        const servers = link(nav, 'Servers');
        expect(servers.getAttribute('href')).toBe('/');
        expect(servers.getAttribute('target')).toBeNull();
        expect(servers.querySelector('svg')).toBeNull();
        expect(link(nav, 'Help').getAttribute('href')).toBe('/docs/help');
        expect(link(nav, 'Help').getAttribute('target')).toBe('_blank');
    });

    test('the links of a category follow the account pages as plain tabs', async () => {
        const nav = await show([
            {
                type: 'dropdown',
                label: 'Community',
                children: [
                    { id: 21, label: 'Forum', url: 'https://forum.example.test/' },
                    { id: 22, label: 'Chat', url: 'https://chat.example.test/' },
                ],
            },
        ]);

        const names = within(nav)
            .getAllByRole('link')
            .map((entry) => entry.textContent);
        // The panel pages have no row of their own here, so the administrator has hidden them.
        expect(names).toEqual(['Security', 'OAuth', 'Forum', 'Chat']);
        expect(within(nav).queryByText('Community')).toBeNull();
    });

    test('the administrator can rename a page and give it his own icon', async () => {
        const nav = await show([{ label: 'My profile', url: '/account', icon: 'heart' }]);

        const profile = link(nav, 'My profile');
        expect(profile.getAttribute('href')).toBe('/account');
        expect(profile.getAttribute('aria-current')).toBe('page');
        expect(within(nav).queryByRole('link', { name: 'Profile' })).toBeNull();
        await waitFor(() => expect(profile.querySelector('svg')?.getAttribute('class')).toContain('heart'));
    });
});

test('no footer is drawn without a copyright text', () => {
    setProviderConfig({});
    rendered = renderView('page.account.overview', { themes });
    expect(rendered.container.querySelector('footer')).toBeNull();
});
