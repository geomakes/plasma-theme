import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
    defineTheme,
    type AppLayoutLink,
    type AppLayoutModel,
    type NavItem,
    type ViewProps,
} from '@pterodactyl/sdk/theme';
import { createTestServer, preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { setProviderConfig } from '../core/configStore';
import type { PlasmaChildLink, PlasmaLink } from '../core/navModel';
import AppLayout from './AppLayout';
import { AreaLayout } from './AreaLayout';
import ServerLayout from './ServerLayout';
import { resetTestLocale } from './testI18n';

type ShellStyle = 'sidebar' | 'topbar' | 'rail' | 'dock';

const plasmaLinks = vi.hoisted(() => ({ current: [] as readonly PlasmaLink[] }));

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');

    return { useT: useTestT };
});

vi.mock('./plasmaLinks', () => ({
    usePlasmaLinks: () => plasmaLinks.current,
}));

function TestSearch({ className }: ViewProps<'app.search'>) {
    return (
        <button type='button' aria-label='Search' className={className}>
            <span aria-hidden='true'>search</span>
        </button>
    );
}

const shellThemes = [
    defineTheme({
        views: {
            'layout.app': AppLayout,
            'layout.account': AreaLayout,
            'layout.admin': AreaLayout,
            'layout.server': ServerLayout,
            'app.search': TestSearch,
        },
    }),
];

const LINKS: readonly AppLayoutLink[] = [
    { id: 'dashboard', label: 'Dashboard', destination: { to: '/' }, exact: true, icon: 'layers' },
    { id: 'admin', label: 'Admin', destination: { to: '/panel' }, exact: false, icon: 'user-cog' },
    { id: 'account', label: 'Account Settings', destination: { to: '/account' }, exact: false, icon: 'user-round' },
];

const SERVER_ID = 'a1b2c3d4';
const DESKTOP_QUERY = '(min-width: 64rem)';

function dashboardModel(overrides: Partial<AppLayoutModel> = {}): AppLayoutModel {
    return {
        brand: { name: 'Pterodactyl', logoUrl: null },
        links: LINKS,
        area: { kind: 'dashboard' },
        user: {
            uuid: '11111111-1111-4111-8111-111111111111',
            username: 'alex',
            email: 'alex@example.test',
            avatar: null,
            rootAdmin: true,
        },
        scheme: 'dark',
        preference: 'dark',
        schemes: ['dark', 'light'],
        setScheme: vi.fn(),
        signOut: vi.fn(),
        signingOut: false,
        ...overrides,
    };
}

function serverNavItem(
    id: string,
    label: string,
    destination: NavItem['destination'],
    icon: string,
    exact = false
): NavItem {
    return { id, label, destination, icon, group: null, order: 0, exact };
}

function serverModel(): AppLayoutModel {
    const server = createTestServer({ identifier: SERVER_ID, name: 'Survival' });

    return {
        ...dashboardModel(),
        area: {
            kind: 'server',
            name: server.attributes.name,
            identifier: SERVER_ID,
            uuid: server.attributes.uuid,
            internalId: server.attributes.internal_id,
            state: 'running',
            conflict: null,
            adminLink: null,
            nav: {
                items: [
                    serverNavItem(
                        'index',
                        'Console',
                        { to: '/server/$id', params: { id: SERVER_ID } },
                        'square-terminal',
                        true
                    ),
                    serverNavItem('files', 'Files', { to: '/server/$id/files', params: { id: SERVER_ID } }, 'folder'),
                    serverNavItem(
                        'settings',
                        'Settings',
                        { to: '/server/$id/settings', params: { id: SERVER_ID } },
                        'settings'
                    ),
                ],
            },
            server,
        },
    };
}

function childLink(overrides: Partial<PlasmaChildLink>): PlasmaChildLink {
    return {
        id: 1,
        type: 'link',
        scope: 'server',
        label: 'Link',
        url: '/',
        icon: null,
        new_tab: false,
        enabled: true,
        permission: '',
        order: 0,
        badge_text: null,
        badge_background: null,
        badge_color: null,
        badge_icon: null,
        ...overrides,
    };
}

function plasmaLink(overrides: Partial<PlasmaLink>): PlasmaLink {
    return { ...childLink(overrides), children: [], ...overrides };
}

const originalMatchMedia = window.matchMedia;

/** Makes `useMediaQuery(DESKTOP_QUERY)` answer like a desktop or a phone viewport. */
function setViewport(desktop: boolean): void {
    window.matchMedia = ((query: string) => ({
        matches: desktop && query === DESKTOP_QUERY,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
    })) as typeof window.matchMedia;
}

function setShellStyle(style: ShellStyle | null): void {
    if (style === null) {
        Reflect.deleteProperty(window, 'SiteConfiguration');
        return;
    }

    Reflect.set(window, 'SiteConfiguration', { theme: { settings: { shell_style: style } } });
}

let rendered: RenderedView | undefined;

beforeEach(async () => {
    resetTestLocale();
    setProviderConfig({});
    setShellStyle(null);
    setViewport(false);
    plasmaLinks.current = [];
    await preloadTheme(shellThemes);
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    window.matchMedia = originalMatchMedia;
    setShellStyle(null);
    setProviderConfig({});
    plasmaLinks.current = [];
    document.body.style.overflow = '';
    vi.clearAllMocks();
});

function shellRoot(): HTMLElement {
    const root = rendered?.container.querySelector<HTMLElement>('.plasma-shell');

    if (root === null || root === undefined) throw new Error('The shell root is not rendered.');

    return root;
}

function shellChrome(style: Exclude<ShellStyle, 'sidebar'>): HTMLElement {
    const selector =
        style === 'topbar' ? '[data-plasma-topbar]' : style === 'rail' ? '[data-plasma-rail]' : '[data-plasma-dock]';
    const node = shellRoot().querySelector<HTMLElement>(selector);

    if (node === null) throw new Error(`The ${style} shell chrome (${selector}) is not rendered.`);

    return node;
}

describe('shell_style: the shell root', () => {
    test('defaults to the sidebar shell and exposes data-plasma-shell on the .plasma-shell root', () => {
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const root = shellRoot();
        expect(root.getAttribute('data-plasma-shell')).toBe('sidebar');
        expect(root.hasAttribute('data-plasma-theme-layout')).toBe(true);
        expect(root.getAttribute('data-plasma-area')).toBe('dashboard');
        expect(root.getAttribute('data-plasma-drawer')).toBe('closed');
        expect(root.querySelector('main')).not.toBeNull();
    });

    test.each(['sidebar', 'topbar', 'rail', 'dock'] as const)(
        'puts data-plasma-shell=%s on the shell root',
        (style) => {
            setShellStyle(style);
            rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

            expect(shellRoot().getAttribute('data-plasma-shell')).toBe(style);
        }
    );
});

describe('sidebar shell (default)', () => {
    test('keeps the classic sidebar, top bar and its visible nav labels', () => {
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const root = shellRoot();
        const sidebar = root.querySelector<HTMLElement>('#plasma-sidebar');

        expect(sidebar?.hasAttribute('data-plasma-rail')).toBe(false);
        expect(root.querySelector('[data-plasma-rail]')).toBeNull();
        expect(root.querySelector('[data-plasma-dock]')).toBeNull();
        expect(root.querySelector('[data-plasma-topbar]')).not.toBeNull();
        expect(within(sidebar as HTMLElement).getByRole('link', { name: 'Dashboard' })).toBeTruthy();
        expect(
            within(sidebar as HTMLElement)
                .getByRole('link', { name: 'Dashboard' })
                .querySelector('.plasma-nav-label')?.className
        ).not.toContain('sr-only');
    });
});

describe('topbar shell', () => {
    test('desktop: the top bar carries the brand, navigation, search, scheme toggle and account menu', () => {
        setShellStyle('topbar');
        setViewport(true);
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const root = shellRoot();
        const topbar = shellChrome('topbar');

        expect(root.querySelector('#plasma-sidebar')).toBeNull();
        expect(root.querySelector('[data-plasma-rail]')).toBeNull();
        expect(root.querySelector('[data-plasma-dock]')).toBeNull();
        expect(topbar.className).toContain('sticky');
        expect(topbar.className).toContain('top-0');

        expect(within(topbar).getByRole('link', { name: 'Pterodactyl, dashboard' })).toBeTruthy();
        for (const name of ['Dashboard', 'Admin', 'Account Settings']) {
            expect(within(topbar).getByRole('link', { name })).toBeTruthy();
        }
        expect(within(topbar).getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(within(topbar).getByRole('button', { name: 'Switch to the light scheme' })).toBeTruthy();
        expect(within(topbar).getByRole('button', { name: /Account menu for alex/ })).toBeTruthy();
        expect(screen.getAllByRole('button', { name: 'Search' })).toHaveLength(1);
    });

    test('desktop admin: keeps the admin nav, slots, Admin chip and the exit-to-client link', () => {
        setShellStyle('topbar');
        setViewport(true);
        rendered = renderView('layout.app', {
            themes: shellThemes,
            fixture: 'adminArea',
            slots: {
                'nav.items.before': () => <span data-testid='nav-before'>Before</span>,
                'panel.navigation.before': () => <span data-testid='panel-before'>Panel before</span>,
                'panel.navigation.after': () => <span data-testid='panel-after'>Panel after</span>,
                'nav.items.after': () => <span data-testid='nav-after'>After</span>,
            },
        });

        const topbar = shellChrome('topbar');

        expect(shellRoot().getAttribute('data-plasma-area')).toBe('admin');
        expect(rootText(topbar)).toContain('Admin');
        expect(within(topbar).getByRole('link', { name: 'Database Hosts' })).toBeTruthy();
        expect(within(topbar).getByRole('link', { name: 'Mounts' })).toBeTruthy();
        expect(within(topbar).getByRole('link', { name: 'API Keys' })).toBeTruthy();
        expect(within(topbar).getByRole('link', { name: 'Exit to client area' }).getAttribute('href')).toBe('/');
        expect(within(topbar).getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(screen.getByTestId('nav-before')).toBeTruthy();
        expect(screen.getByTestId('panel-before')).toBeTruthy();
        expect(screen.getByTestId('panel-after')).toBeTruthy();
        expect(screen.getByTestId('nav-after')).toBeTruthy();
    });

    test('desktop server: keeps the server nav, status, power mounts and server navigation slots', () => {
        setShellStyle('topbar');
        setViewport(true);
        rendered = renderView('layout.app', {
            themes: shellThemes,
            model: serverModel(),
            slots: {
                'nav.items.before': () => <span data-testid='nav-before'>Before</span>,
                'server.navigation.before': ({ data }) => (
                    <span data-testid='server-before'>Before {data.attributes.name}</span>
                ),
                'server.navigation.after': ({ data }) => (
                    <span data-testid='server-after'>Billing for {data.attributes.name}</span>
                ),
                'nav.items.after': () => <span data-testid='nav-after'>After</span>,
            },
        });

        const root = shellRoot();
        const topbar = shellChrome('topbar');

        expect(root.getAttribute('data-plasma-area')).toBe('server');
        expect(root.querySelector('#plasma-sidebar')).toBeNull();
        expect(within(topbar).getByRole('link', { name: 'Console' }).getAttribute('href')).toBe('/server/a1b2c3d4');
        expect(within(topbar).getByRole('link', { name: 'Files' })).toBeTruthy();
        expect(within(topbar).getByRole('link', { name: 'Back to servers' })).toBeTruthy();
        expect(within(topbar).getByRole('status').textContent).toContain('Running');
        expect(within(topbar).getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(within(topbar).getByRole('button', { name: 'Switch to the light scheme' })).toBeTruthy();
        expect(within(topbar).getByRole('button', { name: /Account menu for alex/ })).toBeTruthy();
        expect(topbar.querySelectorAll('.plasma-sidebar-power')).toHaveLength(2);
        expect(screen.getByTestId('nav-before')).toBeTruthy();
        expect(screen.getByTestId('server-before').textContent).toBe('Before Survival');
        expect(screen.getByTestId('server-after').textContent).toBe('Billing for Survival');
        expect(screen.getByTestId('nav-after')).toBeTruthy();
    });

    test('desktop: lists Plasma custom links and Everywhere links with the primary links', () => {
        setShellStyle('topbar');
        setViewport(true);
        plasmaLinks.current = [
            plasmaLink({ id: 3, scope: 'dashboard', label: 'Servers', url: '/' }),
            plasmaLink({ id: 1, scope: 'dashboard', label: 'Wiki', url: 'https://wiki.example.test', new_tab: true }),
            plasmaLink({ id: 2, scope: 'always', label: 'Status', url: 'https://status.example.test' }),
        ];
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const topbar = shellChrome('topbar');
        const wiki = within(topbar).getByRole('link', { name: 'Wiki' });

        expect(wiki.getAttribute('href')).toBe('https://wiki.example.test');
        expect(wiki.getAttribute('target')).toBe('_blank');
        expect(within(topbar).getByRole('link', { name: 'Status' })).toBeTruthy();
        expect(within(topbar).getByRole('link', { name: 'Dashboard' })).toBeTruthy();
    });

    test('the nav bar is the shell, so show_topbar=false does not hide it', () => {
        setShellStyle('topbar');
        setViewport(true);
        setProviderConfig({ show_topbar: false });
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const topbar = shellChrome('topbar');

        expect(within(topbar).getByRole('link', { name: 'Dashboard' })).toBeTruthy();
        expect(screen.getAllByRole('button', { name: 'Search' })).toHaveLength(1);
    });
});

describe('rail shell', () => {
    test('desktop: a floating icon-only rail with branded mark, title/aria-label links and compact controls', () => {
        setShellStyle('rail');
        setViewport(true);
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const root = shellRoot();
        const rail = shellChrome('rail');
        const topbar = shellChrome('topbar');

        expect(root.querySelectorAll('#plasma-sidebar')).toHaveLength(1);
        expect(rail.tagName).toBe('ASIDE');
        expect(rail.id).toBe('plasma-sidebar');
        expect(rail.className).toContain('plasma-rail');
        expect(root.querySelector('[data-plasma-dock]')).toBeNull();

        expect(within(rail).getByRole('link', { name: 'Pterodactyl, dashboard' })).toBeTruthy();
        for (const name of ['Dashboard', 'Admin', 'Account Settings']) {
            const link = within(rail).getByRole('link', { name });
            expect(link.getAttribute('title')).toBe(name);
            expect(link.getAttribute('aria-label')).toBe(name);
            expect(link.querySelector('.plasma-nav-label')?.className).toContain('sr-only');
        }
        expect(within(rail).getByRole('button', { name: /Account menu for alex/ })).toBeTruthy();
        expect(within(rail).getByRole('button', { name: 'Switch to the light scheme' })).toBeTruthy();
        // With the top bar visible, search stays in the sticky top bar (one trigger in the shell).
        expect(within(topbar).getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(screen.getAllByRole('button', { name: 'Search' })).toHaveLength(1);
        expect(topbar.className).toContain('sticky');
    });

    test('desktop: hides the top bar with show_topbar=false and puts search, account and exit-admin in the rail', () => {
        setShellStyle('rail');
        setViewport(true);
        setProviderConfig({ show_topbar: false });
        rendered = renderView('layout.app', { themes: shellThemes, fixture: 'adminArea' });

        const root = shellRoot();
        const rail = shellChrome('rail');

        expect(root.querySelector('[data-plasma-topbar]')).toBeNull();
        expect(within(rail).getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(within(rail).getByRole('link', { name: 'Exit to client area' }).getAttribute('href')).toBe('/');
        expect(within(rail).getByRole('link', { name: 'Database Hosts' })).toBeTruthy();
        expect(screen.getAllByRole('button', { name: 'Search' })).toHaveLength(1);
    });

    test('desktop server: the server header keeps the status, address, back link and both power mounts', () => {
        setShellStyle('rail');
        setViewport(true);
        rendered = renderView('layout.app', { themes: shellThemes, model: serverModel() });

        const root = shellRoot();
        const rail = shellChrome('rail');
        const header = root.querySelector<HTMLElement>('[data-plasma-server-header]');

        if (header === null) throw new Error('The server header is not rendered.');
        expect(root.querySelector('[data-plasma-topbar]')).toBeNull();
        expect(root.querySelector('[data-plasma-rail]')).toBeTruthy();
        expect(within(rail).getByRole('link', { name: 'Console' }).getAttribute('aria-label')).toBe('Console');
        expect(within(rail).getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(within(rail).getByRole('button', { name: /Account menu for alex/ })).toBeTruthy();
        expect(within(rail).getByRole('button', { name: 'Switch to the light scheme' })).toBeTruthy();
        expect(within(header).getByRole('link', { name: 'Back to servers' })).toBeTruthy();
        expect(within(header).getByRole('status').textContent).toContain('Running');
        expect(within(header).getByText('No address assigned')).toBeTruthy();
        expect(header.querySelectorAll('.plasma-sidebar-power')).toHaveLength(2);
        expect(header.className).toContain('sticky');
        expect(screen.getAllByRole('button', { name: 'Search' })).toHaveLength(1);
    });

    test('desktop: lists Plasma custom links and Everywhere links as icon links', () => {
        setShellStyle('rail');
        setViewport(true);
        plasmaLinks.current = [
            plasmaLink({ id: 3, scope: 'dashboard', label: 'Servers', url: '/' }),
            plasmaLink({ id: 1, scope: 'dashboard', label: 'Wiki', url: 'https://wiki.example.test', new_tab: true }),
            plasmaLink({ id: 2, scope: 'always', label: 'Status', url: 'https://status.example.test' }),
        ];
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const rail = shellChrome('rail');
        const wiki = within(rail).getByRole('link', { name: 'Wiki' });

        expect(wiki.getAttribute('href')).toBe('https://wiki.example.test');
        expect(wiki.getAttribute('title')).toBe('Wiki');
        expect(wiki.getAttribute('aria-label')).toBe('Wiki');
        expect(within(rail).getByRole('link', { name: 'Status' })).toBeTruthy();
    });
});

describe('dock shell', () => {
    test('desktop: a fixed bottom dock with brand, icon + label links and no sidebar', () => {
        setShellStyle('dock');
        setViewport(true);
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const root = shellRoot();
        const dock = shellChrome('dock');
        const topbar = shellChrome('topbar');

        expect(root.querySelector('#plasma-sidebar')).toBeNull();
        expect(root.querySelector('[data-plasma-rail]')).toBeNull();
        expect(dock.className).toContain('plasma-dock');
        expect(dock.parentElement?.className).toContain('fixed');
        expect(within(dock).getByRole('link', { name: 'Pterodactyl, dashboard' })).toBeTruthy();
        for (const name of ['Dashboard', 'Admin', 'Account Settings']) {
            const link = within(dock).getByRole('link', { name });
            const label = link.querySelector('.plasma-nav-label');
            expect(label?.textContent).toBe(name);
            expect(label?.className).not.toContain('sr-only');
            expect(link.getAttribute('title')).toBe(name);
        }
        // The top bar keeps search and, with no sidebar footer, the account controls.
        expect(topbar.className).toContain('sticky');
        expect(within(topbar).getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(within(topbar).getByRole('button', { name: 'Switch to the light scheme' })).toBeTruthy();
        expect(within(topbar).getByRole('button', { name: /Account menu for alex/ })).toBeTruthy();
        expect(screen.getAllByRole('button', { name: 'Search' })).toHaveLength(1);
    });

    test('desktop admin: keeps the exit-to-client link in the top bar and the admin links in the dock', () => {
        setShellStyle('dock');
        setViewport(true);
        rendered = renderView('layout.app', { themes: shellThemes, fixture: 'adminArea' });

        const dock = shellChrome('dock');
        const topbar = shellChrome('topbar');

        expect(within(dock).getByRole('link', { name: 'Database Hosts' })).toBeTruthy();
        expect(within(dock).queryByRole('link', { name: 'Exit to client area' })).toBeNull();
        expect(within(topbar).getByRole('link', { name: 'Exit to client area' }).getAttribute('href')).toBe('/');
    });

    test('desktop server: the header owns search, account and power while the dock owns the navigation', () => {
        setShellStyle('dock');
        setViewport(true);
        rendered = renderView('layout.app', { themes: shellThemes, model: serverModel() });

        const root = shellRoot();
        const dock = shellChrome('dock');
        const header = root.querySelector<HTMLElement>('[data-plasma-server-header]');

        if (header === null) throw new Error('The server header is not rendered.');
        expect(root.querySelector('[data-plasma-topbar]')).toBeNull();
        expect(within(dock).getByRole('link', { name: 'Console' }).getAttribute('href')).toBe('/server/a1b2c3d4');
        expect(within(dock).getByRole('link', { name: 'Files' })).toBeTruthy();
        expect(within(header).getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(within(header).getByRole('button', { name: 'Switch to the light scheme' })).toBeTruthy();
        expect(within(header).getByRole('button', { name: /Account menu for alex/ })).toBeTruthy();
        expect(within(header).getByRole('link', { name: 'Back to servers' })).toBeTruthy();
        expect(within(header).getByRole('status').textContent).toContain('Running');
        expect(header.querySelectorAll('.plasma-sidebar-power')).toHaveLength(2);
        expect(header.className).toContain('sticky');
        expect(screen.getAllByRole('button', { name: 'Search' })).toHaveLength(1);
    });

    test('desktop, no top bar: the dock owns search, account controls and the admin exit link', () => {
        setShellStyle('dock');
        setViewport(true);
        setProviderConfig({ show_topbar: false });
        rendered = renderView('layout.app', { themes: shellThemes, fixture: 'adminArea' });

        const root = shellRoot();
        const dock = shellChrome('dock');

        expect(root.querySelector('[data-plasma-topbar]')).toBeNull();
        expect(within(dock).getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(within(dock).getByRole('link', { name: 'Exit to client area' }).getAttribute('href')).toBe('/');
        expect(within(dock).getByRole('link', { name: 'Database Hosts' })).toBeTruthy();
        expect(screen.getAllByRole('button', { name: 'Search' })).toHaveLength(1);
    });

    test('desktop: lists Plasma custom links and Everywhere links in the dock', () => {
        setShellStyle('dock');
        setViewport(true);
        plasmaLinks.current = [
            plasmaLink({ id: 3, scope: 'dashboard', label: 'Servers', url: '/' }),
            plasmaLink({ id: 1, scope: 'dashboard', label: 'Wiki', url: 'https://wiki.example.test', new_tab: true }),
            plasmaLink({ id: 2, scope: 'always', label: 'Status', url: 'https://status.example.test' }),
        ];
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const dock = shellChrome('dock');
        const wiki = within(dock).getByRole('link', { name: 'Wiki' });

        expect(wiki.getAttribute('href')).toBe('https://wiki.example.test');
        expect(wiki.getAttribute('target')).toBe('_blank');
        expect(within(dock).getByRole('link', { name: 'Status' })).toBeTruthy();
    });
});

describe('non-sidebar shells keep the account menu', () => {
    test.each(['topbar', 'rail', 'dock'] as const)('%s: the account menu still signs out', async (style) => {
        setShellStyle(style);
        setViewport(true);
        const signOut = vi.fn();
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel({ signOut }) });

        // The rail keeps the account menu itself; the dock leaves it in the top bar.
        const owner = style === 'rail' ? shellChrome('rail') : shellChrome('topbar');

        fireEvent.click(within(owner).getByRole('button', { name: /Account menu for alex/ }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
        expect(signOut).toHaveBeenCalledOnce();
    });
});

describe('non-sidebar shells keep the area slots', () => {
    test.each(['topbar', 'rail', 'dock'] as const)('%s: account area keeps its navigation slots', (style) => {
        setShellStyle(style);
        setViewport(true);
        rendered = renderView('layout.app', {
            themes: shellThemes,
            fixture: 'accountArea',
            slots: {
                'nav.items.before': () => <span data-testid='nav-before'>Before</span>,
                'nav.items.after': () => <span data-testid='nav-after'>After</span>,
                'account.navigation.before': () => <span data-testid='account-before'>Account before</span>,
                'account.navigation.after': () => <span data-testid='account-after'>Account after</span>,
            },
        });

        expect(shellChrome(style)).toBeTruthy();
        expect(screen.getByTestId('nav-before')).toBeTruthy();
        expect(screen.getByTestId('nav-after')).toBeTruthy();
        expect(screen.getByTestId('account-before')).toBeTruthy();
        expect(screen.getByTestId('account-after')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Account Settings' })).toBeTruthy();
    });

    test.each(['topbar', 'rail', 'dock'] as const)('%s: admin area keeps its navigation slots', (style) => {
        setShellStyle(style);
        setViewport(true);
        rendered = renderView('layout.app', {
            themes: shellThemes,
            fixture: 'adminArea',
            slots: {
                'nav.items.before': () => <span data-testid='nav-before'>Before</span>,
                'panel.navigation.before': () => <span data-testid='panel-before'>Panel before</span>,
                'panel.navigation.after': () => <span data-testid='panel-after'>Panel after</span>,
                'nav.items.after': () => <span data-testid='nav-after'>After</span>,
            },
        });

        expect(shellChrome(style)).toBeTruthy();
        expect(screen.getByTestId('nav-before')).toBeTruthy();
        expect(screen.getByTestId('panel-before')).toBeTruthy();
        expect(screen.getByTestId('panel-after')).toBeTruthy();
        expect(screen.getByTestId('nav-after')).toBeTruthy();
    });

    test.each(['topbar', 'rail', 'dock'] as const)('%s: server area keeps its navigation slots', (style) => {
        setShellStyle(style);
        setViewport(true);
        rendered = renderView('layout.app', {
            themes: shellThemes,
            model: serverModel(),
            slots: {
                'server.navigation.before': ({ data }) => (
                    <span data-testid='server-before'>Console for {data.attributes.name}</span>
                ),
                'server.navigation.after': ({ data }) => (
                    <span data-testid='server-after'>Billing for {data.attributes.name}</span>
                ),
            },
        });

        expect(shellChrome(style)).toBeTruthy();
        expect(screen.getByTestId('server-before').textContent).toBe('Console for Survival');
        expect(screen.getByTestId('server-after').textContent).toBe('Billing for Survival');
    });
});

describe('non-sidebar shells below lg', () => {
    test.each(['topbar', 'rail', 'dock'] as const)(
        '%s: keeps the drawer, the mobile bar and the server navigation',
        (style) => {
            setShellStyle(style);
            setViewport(false);
            rendered = renderView('layout.app', { themes: shellThemes, model: serverModel() });

            const root = shellRoot();
            const aside = root.querySelector<HTMLElement>('#plasma-sidebar');

            if (aside === null) throw new Error('The mobile drawer is not rendered.');
            expect(root.querySelector('[data-plasma-rail]')).toBeNull();
            expect(root.querySelector('[data-plasma-dock]')).toBeNull();
            expect(root.querySelector('[data-plasma-mobile-bar]')).not.toBeNull();
            expect(aside.hasAttribute('data-plasma-rail')).toBe(false);
            expect(within(aside).getByRole('link', { name: 'Console' })).toBeTruthy();
            expect(
                within(aside).getByRole('link', { name: 'Console' }).querySelector('.plasma-nav-label')?.className
            ).not.toContain('sr-only');
            expect(within(aside).getByRole('button', { name: 'Search' })).toBeTruthy();

            expect(root.getAttribute('data-plasma-drawer')).toBe('closed');
            fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
            expect(root.getAttribute('data-plasma-drawer')).toBe('open');
            expect(document.body.style.overflow).toBe('hidden');
            fireEvent.keyDown(document, { key: 'Escape' });
            expect(root.getAttribute('data-plasma-drawer')).toBe('closed');
            expect(document.body.style.overflow).toBe('');
        }
    );

    test('topbar below lg: the drawer opens from the top bar menu button', () => {
        setShellStyle('topbar');
        setViewport(false);
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const root = shellRoot();
        const topbar = shellChrome('topbar');

        expect(root.querySelector('[data-plasma-rail]')).toBeNull();
        expect(root.querySelector('[data-plasma-dock]')).toBeNull();
        expect(within(topbar).getByRole('button', { name: 'Open navigation' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
        expect(root.getAttribute('data-plasma-drawer')).toBe('open');
        expect(
            within(root.querySelector<HTMLElement>('#plasma-sidebar') as HTMLElement).getByRole('link', {
                name: 'Dashboard',
            })
        ).toBeTruthy();
    });
});

function rootText(element: HTMLElement): string {
    return element.textContent ?? '';
}
