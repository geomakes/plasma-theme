import { describe, expect, test } from 'vitest';
import type { NavItem } from '@pterodactyl/sdk/theme';
import type { PlasmaChildLink, PlasmaLink } from '../core/navModel';
import { visibleNavigation } from '../core/navModel';
import {
    customPathnames,
    destinationPaths,
    filterSeenCustomLinks,
    resolveCustomCategories,
    resolveCustomLink,
} from './customNavigation';
import {
    addServerDashboard,
    destinationPathname,
    groupAdminNavigation,
    groupServerNavigation,
    serverCategoryGroup,
    serverDashboardItem,
} from './navigationGroups';

const SERVER = 'a1b2c3d4';

const ENGLISH: Readonly<Record<string, string>> = {
    server_groups_overview: 'Overview',
    server_groups_configuration: 'Configuration',
    server_groups_management: 'Management',
    server_groups_access: 'Access & Logs',
    server_groups_other: 'More',
    admin_groups_basic: 'Basic Administration',
    admin_groups_management: 'Management',
    admin_groups_service: 'Service Management',
    admin_groups_other: 'Other',
};

const t = (key: string): string => ENGLISH[key] ?? key;

function navItem(id: string, label: string, icon: string | null = null): NavItem {
    return { id, label, destination: { to: '/' }, icon, group: null, order: 0, exact: false };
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
    return {
        ...childLink(overrides),
        children: [],
        ...overrides,
    };
}

describe('server sidebar groups', () => {
    test('orders the Panel items into the Stitch groups regardless of their delivered order', () => {
        const items = [
            navItem('index', 'Console'),
            navItem('files', 'Files'),
            navItem('databases', 'Databases'),
            navItem('schedules', 'Schedules'),
            navItem('users', 'Users'),
            navItem('backups', 'Backups'),
            navItem('network', 'Network'),
            navItem('startup', 'Startup'),
            navItem('settings', 'Settings'),
            navItem('activity', 'Activity'),
        ];
        const groups = groupServerNavigation(items, t);

        expect(groups.map((group) => group.label)).toEqual([
            'Overview',
            'Configuration',
            'Management',
            'Access & Logs',
        ]);
        expect(groups.map((group) => group.items.map((item) => item.id))).toEqual([
            ['index'],
            ['schedules', 'network', 'startup', 'settings'],
            ['files', 'databases', 'backups'],
            ['users', 'activity'],
        ]);
    });

    test('puts the Plasma dashboard first in Overview and keeps an unknown item in a last group', () => {
        const items = [
            navItem('index', 'Console'),
            navItem('dashboard', 'Dashboard'),
            navItem('mystery', 'Mystery screen'),
        ];
        const groups = groupServerNavigation(items, t);

        expect(groups[0]?.items.map((item) => item.id)).toEqual(['dashboard', 'index']);
        expect(groups.at(-1)).toMatchObject({ id: 'other', label: 'More' });
        expect(groups.at(-1)?.items.map((item) => item.id)).toEqual(['mystery']);
    });

    test('falls back to the delivered label when an id is not one the design knows', () => {
        const items = [navItem('custom-console', 'Console'), navItem('custom-files', 'Files')];
        const groups = groupServerNavigation(items, t);

        expect(groups.map((group) => group.id)).toEqual(['overview', 'management']);
    });

    test('pages known by id come first, then the ones matched by label in their delivered order', () => {
        const items = [
            navItem('b', ' NETWORK '),
            navItem('a', 'Startup'),
            navItem('settings', 'Ajustes'),
            navItem('schedules', 'Tareas'),
        ];

        expect(groupServerNavigation(items, t)[0]?.items.map((item) => item.id)).toEqual([
            'schedules',
            'settings',
            'b',
            'a',
        ]);
    });

    test('an item is drawn in the first section that claims it only', () => {
        const groups = groupServerNavigation([navItem('files', 'Settings')], t);

        expect(groups.map((group) => group.id)).toEqual(['configuration']);
    });

    test('a default category name maps to its section whatever its case; other names do not', () => {
        expect(serverCategoryGroup(' Access & Logs ')).toBe('access');
        expect(serverCategoryGroup('CONFIGURATION')).toBe('configuration');
        expect(serverCategoryGroup('Shop')).toBeUndefined();
    });
});

describe('the implicit server dashboard', () => {
    const page = (path: string): NavItem => ({
        ...navItem('page', 'Page'),
        destination: { to: path } as unknown as NavItem['destination'],
    });

    test('is an exact extension screen of the server', () => {
        expect(serverDashboardItem(SERVER, 'Dashboard')).toMatchObject({
            id: 'dashboard',
            label: 'Dashboard',
            destination: { extension: 'plasma-theme', screen: 'dashboard', params: { id: SERVER } },
            exact: true,
        });
    });

    test('goes first, unless there is none or the panel already lists that page', () => {
        const items = [page('/account')];
        const dashboard = page('/account/api');

        expect(addServerDashboard(items, dashboard)).toEqual([dashboard, ...items]);
        expect(addServerDashboard(items, null)).toBe(items);
        expect(addServerDashboard(items, page('/account'))).toBe(items);
        const more = [...items, page('/panel')];
        expect(addServerDashboard(more, page('/panel'))).toBe(more);
    });

    test('is still added when its own path cannot be resolved', () => {
        const unresolved = serverDashboardItem(SERVER, 'Dashboard');
        // Another unresolvable item is not the same page.
        const items = [page('/account'), { ...unresolved, id: 'other' }];

        expect(destinationPathname(unresolved.destination)).toBeNull();
        expect(addServerDashboard(items, unresolved)).toEqual([unresolved, ...items]);
    });
});

describe('admin sidebar groups', () => {
    test('divides the admin items into Basic Administration, Management and Service Management', () => {
        const items = [
            navItem('index', 'Overview'),
            navItem('activity', 'Activity'),
            navItem('settings', 'Settings'),
            navItem('users', 'Users'),
            navItem('locations', 'Locations'),
            navItem('nodes', 'Nodes'),
            navItem('servers', 'Servers'),
            navItem('databases', 'Database Hosts'),
            navItem('mounts', 'Mounts'),
            navItem('eggs', 'Eggs'),
            navItem('tags', 'Tags'),
            navItem('extensions', 'Extensions'),
            navItem('themes', 'Themes'),
            navItem('api', 'API Keys'),
            navItem('theme-editor', 'Theme Editor'),
        ];
        const groups = groupAdminNavigation(items, t);

        expect(groups.map((group) => group.label)).toEqual([
            'Basic Administration',
            'Management',
            'Service Management',
        ]);
        expect(groups[0]?.items.map((item) => item.id)).toEqual([
            'index',
            'theme-editor',
            'settings',
            'activity',
            'extensions',
            'themes',
            'api',
        ]);
        expect(groups[1]?.items.map((item) => item.id)).toEqual([
            'databases',
            'locations',
            'nodes',
            'servers',
            'users',
            'tags',
        ]);
        expect(groups[2]?.items.map((item) => item.id)).toEqual(['mounts', 'eggs']);
    });

    test('keeps an unknown admin screen in a last group', () => {
        const groups = groupAdminNavigation([navItem('mystery', 'Mystery'), navItem('eggs', 'Eggs')], t);

        expect(groups.map((group) => [group.id, group.label])).toEqual([
            ['service', 'Service Management'],
            ['other', 'Other'],
        ]);
    });
});

describe('Plasma custom links', () => {
    const links = [
        plasmaLink({
            id: 10,
            type: 'dropdown',
            scope: 'server',
            label: 'Overview',
            children: [
                childLink({ id: 11, label: 'Console', url: '/server/$id', permission: '' }),
                childLink({ id: 12, label: 'Files', url: '/server/$id/files', permission: '' }),
                childLink({ id: 13, label: 'Wiki', url: 'https://wiki.example.test', new_tab: true }),
            ],
        }),
        plasmaLink({ id: 20, scope: 'server', label: 'Shop', url: 'https://shop.example.test', icon: 'store' }),
    ];

    test('resolves each link and drops the ones whose path the Panel navigation already draws', () => {
        const categories = resolveCustomCategories(visibleNavigation(links, 'server', ['*']), SERVER);
        const filtered = filterSeenCustomLinks(categories, new Set([`/server/${SERVER}`]));

        expect(filtered.map((category) => category.label)).toEqual(['Overview', '']);
        expect(filtered[0]?.links.map((entry) => entry.link.label)).toEqual(['Files', 'Wiki']);
        expect(filtered[0]?.links.map((entry) => entry.pathname)).toEqual([`/server/${SERVER}/files`, null]);
        expect(filtered[1]?.links[0]?.link.label).toBe('Shop');
    });

    test('drops unsafe URLs and external links never count as duplicates', () => {
        const unsafe = [plasmaLink({ id: 30, scope: 'server', label: 'Bad', url: 'javascript:alert(1)' })];
        const external = [plasmaLink({ id: 31, scope: 'server', label: 'Same URL', url: 'https://same.example.test' })];

        expect(resolveCustomCategories(visibleNavigation(unsafe, 'server', ['*']), SERVER)).toEqual([]);

        const twice = resolveCustomCategories(
            visibleNavigation(
                [
                    plasmaLink({ id: 32, scope: 'always', label: 'One', url: 'https://same.example.test' }),
                    plasmaLink({ id: 33, scope: 'always', label: 'Two', url: 'https://same.example.test' }),
                ],
                'always',
                []
            ),
            null
        );

        expect(filterSeenCustomLinks(twice, new Set()).flatMap((category) => category.links)).toHaveLength(2);
        expect(
            filterSeenCustomLinks(
                resolveCustomCategories(visibleNavigation(external, 'server', ['*']), SERVER),
                new Set([`/server/${SERVER}`])
            )
        ).toHaveLength(1);
    });

    const visible = (url: string) => ({ id: 1, label: 'L', url, icon: null, newTab: false, badge: null });

    test.each([
        ['/shop?tab=1', '/shop'],
        ['/shop#prices', '/shop'],
        ['/account', '/account'],
        ['/server/$id/files', `/server/${SERVER}/files`],
        ['https://x.test/shop', null],
        ['mailto:a@x.test', null],
    ])('the duplicate check of %s compares %s', (url, pathname) => {
        expect(resolveCustomLink(visible(url), SERVER)?.pathname).toBe(pathname);
    });

    test('a server link has nowhere to go outside a server', () => {
        expect(resolveCustomLink(visible('/server/$id'), null)).toBeNull();
    });

    test('a repeated path is kept once, and a category left without links disappears', () => {
        const categories = resolveCustomCategories(
            visibleNavigation(
                [
                    plasmaLink({ id: 40, scope: 'always', label: 'One', url: '/shop' }),
                    plasmaLink({ id: 41, scope: 'always', label: 'Two', url: '/shop?again' }),
                ],
                'always',
                []
            ),
            null
        );
        const kept = filterSeenCustomLinks(categories, new Set());

        expect(kept.map((category) => category.links.map((entry) => entry.link.label))).toEqual([['One']]);
    });

    test('collects the paths of links and destinations, skipping the ones without a path', () => {
        const categories = resolveCustomCategories(visibleNavigation(links, 'server', ['*']), SERVER);

        expect([...customPathnames(categories)]).toEqual([`/server/${SERVER}`, `/server/${SERVER}/files`]);
        expect([
            ...destinationPaths([{ to: '/account' }, { extension: 'missing', screen: 'gone' }, { to: '/panel' }]),
        ]).toEqual(['/account', '/panel']);
    });
});
