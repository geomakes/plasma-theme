import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createTestServer } from '@pterodactyl/sdk/testing';
import type { AdminArea, AppLayoutLink, AppLayoutModel, NavItem, ServerArea } from '@pterodactyl/sdk/theme';
import type { PlasmaLink } from '../core/navModel';
import { useAdminAreaNavigation, useServerAreaNavigation, useUserAreaNavigation } from './areaNavigation';
import type { ResolvedCustomCategory } from './customNavigation';
import type { NavEntry } from './managedNavigation';

const state = vi.hoisted(() => ({ links: [] as readonly unknown[], screens: new Set<string>() }));

vi.mock('./plasmaLinks', () => ({ usePlasmaLinks: () => state.links }));

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');

    return { useT: useTestT };
});

vi.mock('@pterodactyl/sdk', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@pterodactyl/sdk')>();

    return {
        ...actual,
        // The real router knows no extension screen outside the panel; the test decides which exist.
        resolvePanelDestination: (destination: Parameters<typeof actual.resolvePanelDestination>[0]) => {
            if (!('extension' in destination)) return actual.resolvePanelDestination(destination);
            const { screen } = destination;
            if (!state.screens.has(screen)) throw new Error(`Unknown screen ${screen}`);

            return { pathname: screen === 'dashboard' ? '/server/abc/dashboard' : `/panel/${screen}` };
        },
    };
});

let nextId = 1;

function link(overrides: Partial<PlasmaLink>): PlasmaLink {
    return {
        id: nextId++,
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
        children: [],
        ...overrides,
    };
}

function navItem(id: string, label: string, destination: NavItem['destination'], extensionId?: string): NavItem {
    return {
        id,
        label,
        destination,
        icon: null,
        group: null,
        order: 0,
        exact: false,
        ...(extensionId === undefined ? {} : { extensionId }),
    };
}

const names = <Page extends { readonly label: string }>(entries: readonly NavEntry<Page>[]) =>
    entries.map((entry) => (entry.kind === 'page' ? entry.page.label : `+${entry.entry.link.label}`));

const customNames = (categories: readonly ResolvedCustomCategory[]) =>
    categories.map(({ label, links }) => [label, ...links.map((entry) => entry.link.label)]);

beforeEach(() => {
    state.links = [];
    state.screens = new Set();
});

describe('the dashboard and account areas', () => {
    const DASHBOARD: AppLayoutLink = {
        id: 'dashboard',
        label: 'Dashboard',
        destination: { to: '/' },
        exact: true,
        icon: 'layers',
    };
    const ADMIN: AppLayoutLink = { ...DASHBOARD, id: 'admin', label: 'Admin', destination: { to: '/panel' } };

    function navigation(links: readonly AppLayoutLink[], rootAdmin: boolean, kind: 'dashboard' | 'account') {
        const area = kind === 'dashboard' ? { kind } : { kind, nav: { items: [] } };
        const model = { links, area, user: { rootAdmin } } as unknown as AppLayoutModel;

        return renderHook(() => useUserAreaNavigation(model, area)).result.current;
    }

    test('an administrator always gets the Administration link, once', () => {
        const added = navigation([DASHBOARD], true, 'dashboard').primary;

        expect(names(added)).toEqual(['Dashboard', 'Administration']);
        expect(added[1]).toMatchObject({ kind: 'page', page: { id: 'admin', destination: { to: '/panel' } } });
        expect(names(navigation([DASHBOARD, ADMIN], true, 'dashboard').primary)).toEqual(['Dashboard', 'Admin']);
        expect(names(navigation([DASHBOARD], false, 'dashboard').primary)).toEqual(['Dashboard']);
    });

    test('dashboard links join the list, and named categories follow as blocks', () => {
        state.links = [
            link({ scope: 'dashboard', label: 'Servers', url: '/', order: 0 }),
            link({ scope: 'dashboard', label: 'Wiki', url: '/wiki', order: 1 }),
            link({
                scope: 'dashboard',
                type: 'dropdown',
                label: 'Help',
                order: 2,
                children: [link({ label: 'Docs', url: '/docs' })],
            }),
        ];
        const { primary, custom } = navigation([DASHBOARD], false, 'dashboard');

        expect(names(primary)).toEqual(['Dashboard', '+Wiki']);
        expect(customNames(custom)).toEqual([['Help', 'Docs']]);
    });

    test('Everywhere links never repeat a page, a dashboard link or a category link', () => {
        state.links = [
            link({ scope: 'dashboard', label: 'Servers', url: '/' }),
            link({ scope: 'dashboard', label: 'Wiki', url: '/wiki' }),
            link({
                scope: 'dashboard',
                type: 'dropdown',
                label: 'Help',
                children: [link({ label: 'Docs', url: '/docs' })],
            }),
            ...['/', '/wiki', '/docs', '/status', 'https://x.test'].map((url) =>
                link({ scope: 'always', label: `Always ${url}`, url })
            ),
        ];

        expect(customNames(navigation([DASHBOARD], false, 'dashboard').everywhere)).toEqual([
            ['', 'Always /status'],
            ['', 'Always https://x.test'],
        ]);
    });

    test('the account area keeps the panel links only, but still offers the Everywhere ones', () => {
        state.links = [
            link({ scope: 'dashboard', label: 'Servers', url: '/' }),
            link({ scope: 'dashboard', label: 'Wiki', url: '/wiki' }),
            link({
                scope: 'dashboard',
                type: 'dropdown',
                label: 'Help',
                children: [link({ label: 'Docs', url: '/docs' })],
            }),
            link({ scope: 'always', label: 'Always wiki', url: '/wiki' }),
        ];
        const { primary, custom, everywhere } = navigation([DASHBOARD], false, 'account');

        expect(names(primary)).toEqual(['Dashboard']);
        expect(custom).toEqual([]);
        // The wiki is not drawn by the account sidebar, so its Everywhere link is no duplicate there.
        expect(customNames(everywhere)).toEqual([['', 'Always wiki']]);
    });
});

describe('the admin area', () => {
    const overview = navItem('index', 'Overview', { to: '/panel' });

    function navigation(...items: NavItem[]) {
        const area = { kind: 'admin', nav: { items } } as unknown as AdminArea;

        return renderHook(() => useAdminAreaNavigation(area)).result.current;
    }

    const ids = (groups: ReturnType<typeof navigation>['groups']) =>
        groups.map((group) => [group.id, ...group.items.map((item) => item.id)]);

    test('adds the Theme Editor when its screen exists and the panel does not list it', () => {
        state.screens.add('theme-editor');
        const { groups } = navigation(overview);

        expect(ids(groups)).toEqual([['basic', 'index', 'theme-editor']]);
        expect(groups[0]?.items[1]).toMatchObject({
            label: 'Theme editor',
            destination: { extension: 'plasma-theme', screen: 'theme-editor' },
            extensionId: 'plasma-theme',
            order: 1,
            exact: false,
        });
    });

    test('leaves it out while its screen is not registered', () => {
        expect(ids(navigation(overview).groups)).toEqual([['basic', 'index']]);
    });

    test('does not repeat the one the panel lists, but another extension may use the same id', () => {
        state.screens.add('theme-editor');
        const editor = { extension: 'plasma-theme', screen: 'theme-editor' } as const;

        expect(ids(navigation(overview, navItem('theme-editor', 'Mine', editor, 'plasma-theme')).groups)).toEqual([
            ['basic', 'index', 'theme-editor'],
        ]);
        expect(ids(navigation(overview, navItem('theme-editor', 'Other', editor, 'other')).groups)).toEqual([
            ['basic', 'index', 'theme-editor', 'theme-editor'],
        ]);
    });

    test('an Everywhere link to a listed page is left out', () => {
        state.links = [
            link({ scope: 'always', label: 'Panel', url: '/panel' }),
            link({ scope: 'always', label: 'Status', url: '/status' }),
        ];

        expect(customNames(navigation(overview).everywhere)).toEqual([['', 'Status']]);
    });
});

describe('the server area', () => {
    const console = navItem('index', 'Console', { to: '/server/$id', params: { id: 'abc' } });

    function navigation(overrides: Partial<ServerArea> = {}) {
        const area = {
            kind: 'server',
            identifier: 'abc',
            state: 'running',
            conflict: null,
            adminLink: null,
            nav: { items: [console] },
            server: createTestServer({ identifier: 'abc', owner: false, permissions: ['file.read'] }),
            ...overrides,
        } as unknown as ServerArea;

        return renderHook(() => useServerAreaNavigation(area)).result.current;
    }

    const sectionNames = ({ sections }: ReturnType<typeof navigation>) =>
        sections.map((section) => [section.label, ...names(section.entries)]);

    test('puts the Plasma dashboard before the console once its screen exists', () => {
        expect(sectionNames(navigation())).toEqual([['Overview', 'Console']]);
        state.screens.add('dashboard');
        expect(sectionNames(navigation())).toEqual([['Overview', 'Dashboard', 'Console']]);
    });

    test('draws the links the visitor is permitted to use', () => {
        state.links = [
            link({ label: 'Open to all', url: '/server/$id/one' }),
            link({ label: 'Readers', url: '/server/$id/two', permission: 'file.read' }),
            link({ label: 'Writers', url: '/server/$id/three', permission: 'file.write' }),
        ];

        expect(sectionNames(navigation()).flat()).toEqual(['', '+Open to all', '', '+Readers']);
    });

    test('a server without delivered grants shows no restricted link', () => {
        state.links = [
            link({ label: 'Readers', url: '/server/$id/two', permission: 'file.read' }),
            link({ label: 'Open to all', url: '/server/$id/one' }),
        ];
        const { meta: _meta, ...server } = createTestServer({ identifier: 'abc' });

        expect(sectionNames(navigation({ server: server as ServerArea['server'] }))).toEqual([['', '+Open to all']]);
    });

    test('Everywhere links repeat neither the pages, the admin link nor the server links', () => {
        state.links = [
            link({ label: 'Map', url: '/server/$id/map' }),
            ...['/server/$id', '/server/$id/map', '/panel', '/status'].map((url) =>
                link({ scope: 'always', label: url, url })
            ),
        ];
        const adminLink = navItem('admin', 'Open Admin Area', { to: '/panel' });

        expect(customNames(navigation({ adminLink }).everywhere)).toEqual([['', '/status']]);
        expect(navigation({ adminLink }).adminLink).toBe(adminLink);
        expect(customNames(navigation().everywhere)).toEqual([
            ['', '/panel'],
            ['', '/status'],
        ]);
    });

    test('carries the badge rules of the server screens and its status', () => {
        state.links = [link({ type: 'badge', url: 'mc:players', badge_text: 'New' })];
        const { badges, status } = navigation({ conflict: 'suspended' });

        expect(badges.get('mc:players')).toMatchObject({ hidden: false, badge: { text: 'New' } });
        expect(status).toEqual({ label: 'Suspended', tone: 'danger' });
    });
});
