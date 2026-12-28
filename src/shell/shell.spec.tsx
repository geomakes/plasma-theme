import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
    defineTheme,
    type AppLayoutLink,
    type AppLayoutModel,
    type ServerLayoutModel,
    type ViewProps,
} from '@pterodactyl/sdk/theme';
import {
    createTestServer,
    preloadTheme,
    renderView,
    renderWithTheme,
    type RenderedView,
} from '@pterodactyl/sdk/testing';
import { setProviderConfig } from '../core/configStore';
import type { PlasmaChildLink, PlasmaLink } from '../core/navModel';
import AppLayout from './AppLayout';
import { AreaLayout } from './AreaLayout';
import { PageFooter } from './PageFooter';
import ServerLayout from './ServerLayout';
import { registerServerFrameSection } from './serverFrame';
import { resetTestLocale } from './testI18n';
import { initialsOf } from './UserAvatar';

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

let rendered: RenderedView | undefined;

beforeEach(async () => {
    resetTestLocale();
    setProviderConfig({});
    plasmaLinks.current = [];
    await preloadTheme(shellThemes);
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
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

describe('AppLayout: the Stitch app shell', () => {
    test('renders the admin fixture and keeps the nav.items.before and nav.items.after slots', () => {
        rendered = renderView('layout.app', {
            themes: shellThemes,
            fixture: 'admin',
            slots: {
                'nav.items.before': () => <span data-testid='nav-before'>Before the links</span>,
                'nav.items.after': () => <span data-testid='nav-after'>After the links</span>,
            },
        });

        expect(rendered.container.querySelector('[data-plasma-theme-layout] main')).not.toBeNull();
        expect(screen.getByTestId('nav-before')).toBeTruthy();
        expect(screen.getByTestId('nav-after')).toBeTruthy();
        expect(shellRoot().getAttribute('data-plasma-area')).toBe('dashboard');
        expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe('/');
        expect(screen.getByRole('link', { name: 'Admin' }).getAttribute('href')).toBe('/panel');
        expect(screen.getByRole('link', { name: 'Account Settings' }).getAttribute('href')).toBe('/account');
        expect(rendered.container.querySelector('[data-plasma-topbar]')).not.toBeNull();
        expect(rendered.container.querySelector('[data-plasma-mobile-bar]')).toBeNull();
    });

    test('draws the Stitch wordmark when the brand has no logo', () => {
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        const brand = screen.getByRole('link', { name: 'Pterodactyl, dashboard' });

        expect(brand.querySelector('img')).toBeNull();
        expect(brand.textContent).toContain('Pterodactyl');
    });

    test('uses model.brand.logoUrl as the wordmark when the panel provides one', () => {
        rendered = renderView('layout.app', { themes: shellThemes, fixture: 'logo' });

        const brand = screen.getByRole('link', { name: 'Pterodactyl, dashboard' });
        const logo = brand.querySelector('img');

        expect(logo?.getAttribute('src')).toBe('/favicons/android-chrome-192x192.png');
        // A fixed height, not a maximum: an SVG without a size of its own was drawn 0 px wide.
        expect(logo?.className).toContain('h-8');
    });

    test('prefers the configured site name over the panel brand name', () => {
        setProviderConfig({ site_name: 'Crimson Host' });
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        expect(screen.getByRole('link', { name: 'Crimson Host, dashboard' })).toBeTruthy();
    });

    test('switches the scheme with model.setScheme and shows light_mode while dark', () => {
        const setScheme = vi.fn();
        rendered = renderView('layout.app', {
            themes: shellThemes,
            model: dashboardModel({ setScheme, preference: 'dark', scheme: 'dark' }),
        });

        const toggles = screen.getAllByRole('button', { name: 'Switch to the light scheme' });

        expect(toggles.length).toBeGreaterThan(0);
        fireEvent.click(toggles[0]!);
        expect(setScheme).toHaveBeenCalledWith('light');
    });

    test('offers the account menu with the admin area and sign out', async () => {
        const signOut = vi.fn();
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel({ signOut }) });

        const triggers = screen.getAllByRole('button', { name: /Account menu for alex/ });

        expect(triggers.length).toBeGreaterThan(0);
        fireEvent.click(triggers[0]!);
        expect(await screen.findByRole('menuitem', { name: 'Account' })).toBeTruthy();
        expect(screen.getByRole('menuitem', { name: 'Admin panel' })).toBeTruthy();
        fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
        expect(signOut).toHaveBeenCalledOnce();
    });

    test('opens the mobile drawer from the menu button and closes it with Escape', () => {
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        expect(shellRoot().getAttribute('data-plasma-drawer')).toBe('closed');
        fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
        expect(shellRoot().getAttribute('data-plasma-drawer')).toBe('open');
        expect(document.body.style.overflow).toBe('hidden');

        fireEvent.keyDown(document, { key: 'Escape' });
        expect(shellRoot().getAttribute('data-plasma-drawer')).toBe('closed');
        expect(document.body.style.overflow).toBe('');
    });

    test('hides the top bar when show_topbar is off and keeps one search trigger in the sidebar', () => {
        setProviderConfig({ show_topbar: false });
        rendered = renderView('layout.app', { themes: shellThemes, fixture: 'admin' });

        expect(rendered.container.querySelector('[data-plasma-topbar]')).toBeNull();
        expect(rendered.container.querySelector('[data-plasma-mobile-bar]')).not.toBeNull();
        expect(screen.getAllByRole('button', { name: 'Search' })).toHaveLength(1);
        expect(screen.getByRole('link', { name: 'Dashboard' })).toBeTruthy();
    });

    test('shows the configured Discord and support links in the top bar', () => {
        setProviderConfig({
            show_discord_navbar: true,
            discord_invite_link: 'https://discord.example.test',
            show_email_navbar: true,
            support_link: 'https://support.example.test',
        });
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        expect(screen.getByRole('link', { name: 'Discord community' }).getAttribute('href')).toBe(
            'https://discord.example.test'
        );
        expect(screen.getByRole('link', { name: 'Support' }).getAttribute('href')).toBe('https://support.example.test');
    });

    test('draws a custom dashboard link once and filters the default duplicate of a model link', () => {
        plasmaLinks.current = [
            plasmaLink({ id: 1, scope: 'dashboard', label: 'Servers', url: '/' }),
            plasmaLink({ id: 2, scope: 'dashboard', label: 'Wiki', url: 'https://wiki.example.test', new_tab: true }),
        ];
        rendered = renderView('layout.app', { themes: shellThemes, fixture: 'user' });

        const wiki = screen.getByRole('link', { name: 'Wiki' });

        expect(wiki.getAttribute('href')).toBe('https://wiki.example.test');
        expect(wiki.getAttribute('target')).toBe('_blank');
        expect(wiki.getAttribute('rel')).toBe('noopener noreferrer');
        expect(screen.queryByRole('link', { name: 'Servers' })).toBeNull();
        expect(screen.getByRole('link', { name: 'Dashboard' })).toBeTruthy();
    });

    test('server area: draws the grouped server sidebar, no top bar, and the server navigation slots', () => {
        rendered = renderView('layout.app', {
            themes: shellThemes,
            fixture: 'serverArea',
            slots: {
                'nav.items.before': () => <span data-testid='nav-before'>Before</span>,
                'server.navigation.before': () => <span data-testid='console-slot'>Side console</span>,
                'server.navigation.after': ({ data }) => (
                    <span data-testid='extras-slot'>Billing for {data.attributes.name}</span>
                ),
            },
        });

        expect(shellRoot().getAttribute('data-plasma-area')).toBe('server');
        expect(rendered.container.querySelector('[data-plasma-topbar]')).toBeNull();
        expect(rendered.container.querySelector('[data-plasma-mobile-bar]')).not.toBeNull();
        expect(screen.getByRole('link', { name: 'Console' }).getAttribute('href')).toBe('/server/a1b2c3d4');
        expect(screen.queryByRole('link', { name: 'Database Hosts' })).toBeNull();
        expect(screen.getByText('Overview')).toBeTruthy();
        expect(screen.getByText('Configuration')).toBeTruthy();
        expect(screen.getByText('Management')).toBeTruthy();
        expect(screen.getByText('Access & Logs')).toBeTruthy();
        // The state is the plain word: no colour dot beside it.
        const status = screen.getByRole('status');
        expect(status.textContent).toBe('Running');
        expect(status.childElementCount).toBe(0);
        expect(status.className).toContain('text-label-sm');
        expect(screen.getByTestId('nav-before')).toBeTruthy();
        expect(screen.getByTestId('console-slot')).toBeTruthy();
        expect(screen.getByTestId('extras-slot').textContent).toBe('Billing for Survival');
        expect(screen.queryByRole('link', { name: 'Open Admin Area' })).toBeNull();
    });

    test("server area: the administrator's rows name, order, hide and add to the pages of a category", () => {
        plasmaLinks.current = [
            plasmaLink({
                id: 10,
                type: 'dropdown',
                scope: 'server',
                label: 'Overview',
                children: [
                    childLink({ id: 12, order: 0, label: 'Tienda', url: 'https://shop.example.test', new_tab: true }),
                    childLink({ id: 11, order: 1, label: 'Terminal', url: '/server/$id' }),
                ],
            }),
        ];
        rendered = renderView('layout.app', { themes: shellThemes, fixture: 'serverArea' });

        const nav = screen.getByRole('navigation', { name: 'Server navigation' });
        const names = within(nav)
            .getAllByRole('link')
            .map((link) => link.textContent);

        expect(names.slice(0, 2)).toEqual(['Tienda', 'Terminal']);
        // The category lists neither page, so both are hidden.
        expect(names).not.toContain('Files');
        expect(names).not.toContain('Console');
        expect(screen.getAllByText('Overview')).toHaveLength(1);
    });

    test('account area: keeps the primary links and slots but draws no account-scope navigation in the sidebar', () => {
        plasmaLinks.current = [
            plasmaLink({ id: 1, scope: 'account', label: 'Billing', url: '/account/billing' }),
            plasmaLink({ id: 2, scope: 'always', label: 'Status', url: 'https://status.example.test' }),
        ];
        rendered = renderView('layout.app', {
            themes: shellThemes,
            model: {
                ...dashboardModel(),
                area: {
                    kind: 'account',
                    nav: {
                        items: [
                            {
                                id: 'security',
                                label: 'Security',
                                destination: { to: '/account/api' },
                                icon: 'shield',
                                group: null,
                                order: 1,
                                exact: true,
                                extensionId: 'plasma-theme',
                            },
                        ],
                    },
                },
            },
            slots: {
                'nav.items.before': () => <span data-testid='nav-before'>Before</span>,
                'account.navigation.before': () => <span data-testid='account-before'>Account before</span>,
                'account.navigation.after': () => <span data-testid='account-after'>Account after</span>,
            },
        });

        expect(shellRoot().getAttribute('data-plasma-area')).toBe('account');
        expect(screen.getByTestId('nav-before')).toBeTruthy();
        expect(screen.getByTestId('account-before')).toBeTruthy();
        expect(screen.getByTestId('account-after')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Dashboard' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Admin' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Account Settings' })).toBeTruthy();
        // The account pages draw the integrated AccountSubNav; the sidebar draws no account-scope
        // links: no Panel account items, no extension screens and no Plasma custom account links.
        expect(screen.queryByRole('link', { name: 'Account' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'Security' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'API Credentials' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'SSH Keys' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'Activity' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'Billing' })).toBeNull();
        // "Everywhere" links are not account navigation and keep rendering.
        expect(screen.getByRole('link', { name: 'Status' })).toBeTruthy();
    });

    test('admin area: groups the admin navigation and renders the panel navigation slots', () => {
        rendered = renderView('layout.app', {
            themes: shellThemes,
            fixture: 'adminArea',
            slots: {
                'panel.navigation.before': () => <span data-testid='panel-before'>Panel before</span>,
                'panel.navigation.after': () => <span data-testid='panel-after'>Panel after</span>,
            },
        });

        expect(shellRoot().getAttribute('data-plasma-area')).toBe('admin');
        expect(rendered.container.querySelector('[data-plasma-topbar]')).not.toBeNull();
        expect(screen.getByTestId('panel-before')).toBeTruthy();
        expect(screen.getByTestId('panel-after')).toBeTruthy();
        expect(screen.getByText('Basic Administration')).toBeTruthy();
        expect(screen.getByText('Service Management')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('href')).toBe('/panel');
        expect(screen.getByRole('link', { name: 'Database Hosts' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Mounts' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'API Keys' })).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Console' })).toBeNull();
        expect(screen.getByRole('link', { name: 'Exit to client area' }).getAttribute('href')).toBe('/');
    });

    test('admin top bar: draws the Admin context as a Stitch mono mini-box, not a secondary pill', () => {
        rendered = renderView('layout.app', { themes: shellThemes, fixture: 'adminArea' });

        const topbar = rendered.container.querySelector<HTMLElement>('[data-plasma-topbar]');
        if (topbar === null) throw new Error('The top bar is not rendered.');
        const chip = within(topbar).getByText('Admin');

        expect(chip.className).toContain('font-mono');
        expect(chip.className).toContain('border-light-outline');
        expect(chip.className).toContain('bg-light-surface');
        expect(chip.className).toContain('px-sm');
        expect(chip.className).toContain('rounded-sm');
        expect(chip.className).not.toContain('rounded-full');
        expect(chip.className).not.toContain('secondary');
    });
});

describe('AppLayout: keyboard and drawer', () => {
    const settings = (values: Readonly<Record<string, unknown>>) =>
        Reflect.set(window, 'SiteConfiguration', { theme: { settings: values } });
    const originalMatchMedia = window.matchMedia;

    afterEach(() => {
        window.matchMedia = originalMatchMedia;
        Reflect.deleteProperty(window, 'SiteConfiguration');
        window.localStorage.removeItem('plasma-locale');
        document.documentElement.lang = 'en';
    });

    /** Mounts the shell with a search trigger like the real one, and reports its clicks. */
    function mountWithSearch(): ReturnType<typeof vi.fn> {
        const onSearch = vi.fn();
        const Search = () => (
            <button type='button' data-plasma-search-trigger='' aria-label='Search' onClick={onSearch} />
        );
        rendered = renderView('layout.app', {
            themes: [...shellThemes, defineTheme({ views: { 'app.search': Search } })],
            model: dashboardModel(),
        });

        return onSearch;
    }

    test.each([{ ctrlKey: true }, { metaKey: true }])(
        '%o with K opens the search and takes the key over',
        (modifier) => {
            const onSearch = mountWithSearch();

            expect(fireEvent.keyDown(window, { key: 'K', ...modifier })).toBe(false);
            expect(onSearch).toHaveBeenCalledOnce();
        }
    );

    test.each([{ key: 'k' }, { key: 'k', ctrlKey: true, altKey: true }, { key: 'j', ctrlKey: true }])(
        '%o is left to the page',
        (init) => {
            const onSearch = mountWithSearch();

            expect(fireEvent.keyDown(window, init)).toBe(true);
            expect(onSearch).not.toHaveBeenCalled();
        }
    );

    test('a shortcut another part of the page handled is not handled twice', () => {
        const onSearch = mountWithSearch();
        const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true });
        event.preventDefault();
        window.dispatchEvent(event);

        expect(onSearch).not.toHaveBeenCalled();
    });

    test('global_keybinds off leaves the shortcut to the browser', () => {
        settings({ global_keybinds: false });
        const onSearch = mountWithSearch();

        expect(fireEvent.keyDown(window, { key: 'k', ctrlKey: true })).toBe(true);
        expect(onSearch).not.toHaveBeenCalled();
    });

    test('without a search trigger the shortcut keeps its browser meaning', () => {
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });

        expect(fireEvent.keyDown(window, { key: 'k', ctrlKey: true })).toBe(true);
    });

    test('the remembered language is applied only while the switcher is on', () => {
        document.documentElement.lang = 'en';
        window.localStorage.setItem('plasma-locale', 'es');
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });
        expect(document.documentElement.lang).toBe('en');
        rendered.unmount();

        settings({ language_switcher: true });
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });
        expect(document.documentElement.lang).toBe('es');
    });

    test('the drawer closes from its scrim and its close button, and other keys keep it open', () => {
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });
        const open = () => fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
        const drawer = () => shellRoot().getAttribute('data-plasma-drawer');

        open();
        fireEvent.keyDown(document, { key: 'a' });
        expect(drawer()).toBe('open');
        fireEvent.click(shellRoot().querySelector('.plasma-scrim')!);
        expect(drawer()).toBe('closed');
        expect(shellRoot().querySelector('.plasma-scrim')).toBeNull();

        open();
        const sidebar = shellRoot().querySelector<HTMLElement>('#plasma-sidebar')!;
        fireEvent.click(within(sidebar).getByRole('button', { name: 'Close navigation' }));
        expect(drawer()).toBe('closed');
    });

    test('growing to a desktop viewport closes the drawer', () => {
        const listeners = new Set<() => void>();
        let desktop = false;
        window.matchMedia = ((media: string) => ({
            media,
            get matches() {
                return desktop;
            },
            addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
            removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
        })) as unknown as typeof window.matchMedia;
        rendered = renderView('layout.app', { themes: shellThemes, model: dashboardModel() });
        fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
        expect(shellRoot().getAttribute('data-plasma-drawer')).toBe('open');

        act(() => {
            desktop = true;
            listeners.forEach((listener) => listener());
        });
        expect(shellRoot().getAttribute('data-plasma-drawer')).toBe('closed');
        expect(document.body.style.overflow).toBe('');
    });

    test('a server managed by an administrator links to its admin page', () => {
        const server = createTestServer({ identifier: 'a1b2c3d4', name: 'Survival' });
        rendered = renderView('layout.app', {
            themes: shellThemes,
            model: dashboardModel({
                area: {
                    kind: 'server',
                    name: 'Survival',
                    identifier: 'a1b2c3d4',
                    uuid: server.attributes.uuid,
                    internalId: 1,
                    state: 'running',
                    conflict: null,
                    nav: { items: [] },
                    server,
                    adminLink: {
                        id: 'admin',
                        label: 'Open Admin Area',
                        destination: { to: '/panel' },
                        icon: null,
                        group: null,
                        order: 0,
                        exact: false,
                    },
                },
            }),
        });

        expect(screen.getByRole('link', { name: 'Open Admin Area' }).getAttribute('href')).toBe('/panel');
        expect(screen.getByText('Administration')).not.toBeNull();
    });
});

describe('AreaLayout', () => {
    test('places the page in the main landmark, with the class it is given', () => {
        rendered = renderWithTheme(<AreaLayout className='custom'>Page</AreaLayout>, { themes: shellThemes });
        expect(screen.getByRole('main').textContent).toBe('Page');
        expect(screen.getByRole('main').className).toContain('custom');

        rendered = renderWithTheme(<AreaLayout>Other</AreaLayout>, { themes: shellThemes });
        expect(screen.getByRole('main').className).not.toContain('custom');
    });
});

describe('ServerLayout: the thin server frame', () => {
    test('renders the server layout without a banner or a navigation column', () => {
        rendered = renderView('layout.server', { themes: shellThemes, fixture: 'owner' });

        expect(rendered.container.querySelector('[data-plasma-server="a1b2c3d4"]')).not.toBeNull();
        expect(rendered.container.querySelector('header')).toBeNull();
        expect(rendered.container.querySelector('nav')).toBeNull();
    });

    test('places the top and above-content frame sections before the page, without a banner', () => {
        registerServerFrameSection({
            id: 'spec-top',
            placement: 'top',
            component: () => <p data-testid='frame-top'>Top section</p>,
        });
        registerServerFrameSection({
            id: 'spec-above',
            placement: 'aboveContent',
            component: () => <p data-testid='frame-above'>Above-content section</p>,
        });

        const server = createTestServer({ identifier: 'a1b2c3d4', name: 'Survival' });
        const model: ServerLayoutModel = {
            name: server.attributes.name,
            identifier: 'a1b2c3d4',
            uuid: server.attributes.uuid,
            internalId: server.attributes.internal_id,
            state: 'running',
            conflict: null,
            adminLink: null,
            nav: { items: [] },
            server,
        };

        function NoDefault() {
            return null;
        }

        rendered = renderWithTheme(
            <ServerLayout model={model} Default={NoDefault}>
                <p data-testid='page-content'>Page content</p>
            </ServerLayout>,
            { themes: shellThemes }
        );

        const testIds = Array.from(rendered.container.querySelectorAll('[data-testid]')).map((element) =>
            element.getAttribute('data-testid')
        );

        expect(testIds).toEqual(['frame-top', 'frame-above', 'page-content']);
        expect(rendered.container.querySelector('header')).toBeNull();
        expect(rendered.container.querySelector('h1')).toBeNull();
    });
});

describe('UserAvatar initials', () => {
    test('derives up to two initials from the username', () => {
        expect(initialsOf('alex')).toBe('A');
        expect(initialsOf('neo1775')).toBe('N');
        expect(initialsOf('Alex Kowalski')).toBe('AK');
        expect(initialsOf('alex.kowalski')).toBe('AK');
        expect(initialsOf('   ')).toBe('?');
    });
});

describe('PageFooter', () => {
    test('wraps the configured copyright text in the layout hook', () => {
        setProviderConfig({ copyright_text: 'Plasma © 2026' });
        rendered = renderWithTheme(<PageFooter />, { themes: shellThemes });

        const wrap = rendered.container.querySelector('.plasma-footer-wrap');
        expect(wrap?.textContent).toBe('Plasma © 2026');
        expect(wrap?.querySelector('.plasma-footer-text')?.textContent).toBe('Plasma © 2026');
    });

    test.each([undefined, '  '])('draws nothing for the text %o', (text) => {
        setProviderConfig({ copyright_text: text });
        rendered = renderWithTheme(<PageFooter />, { themes: shellThemes });

        expect(rendered.container.innerHTML).toBe('');
    });
});
