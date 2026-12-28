import { describe, expect, test, vi } from 'vitest';
import type { NavItem } from '@pterodactyl/sdk/theme';
import type { ResolvedCustomCategory, ResolvedCustomLink } from './customNavigation';
import {
    arrangePages,
    arrangeServerNavigation,
    isManagedPath,
    primaryPages,
    rowOverrides,
    type NavEntry,
} from './managedNavigation';
import { groupServerNavigation } from './navigationGroups';

vi.mock('@pterodactyl/sdk', () => ({
    resolvePanelDestination: ({ to }: { readonly to?: string }) => {
        if (to === undefined) throw new Error('Unknown screen');

        return { pathname: to };
    },
}));

let nextId = 1;

function row(label: string, pathname: string | null, icon: string | null = null): ResolvedCustomLink {
    return {
        link: { id: nextId++, label, url: pathname ?? 'https://x.test', icon, newTab: false, badge: null },
        target: { kind: 'href', href: pathname ?? 'https://x.test', external: pathname === null },
        pathname,
    };
}

function category(label: string, ...links: ResolvedCustomLink[]): ResolvedCustomCategory {
    return { id: nextId++, label, icon: 'tag', links };
}

function item(id: string, label: string, extensionId?: string): NavItem {
    const to = `/server/abc${id === 'index' ? '' : `/${id}`}`;

    return {
        id,
        label,
        destination: { to } as unknown as NavItem['destination'],
        icon: null,
        group: null,
        order: 0,
        exact: true,
        ...(extensionId === undefined ? {} : { extensionId }),
    };
}

const names = <Page extends { readonly label: string }>(entries: readonly NavEntry<Page>[]) =>
    entries.map((entry) => (entry.kind === 'page' ? entry.page.label : `+${entry.entry.link.label}`));

describe('the server navigation', () => {
    const items = [
        item('index', 'Consola'),
        item('files', 'Archivos'),
        item('backups', 'Copias'),
        item('mc', 'Minecraft', 'mc'),
    ];
    const design = groupServerNavigation(items, (key) => key);
    const arrange = (...categories: ResolvedCustomCategory[]) =>
        arrangeServerNavigation(items, categories, design, 'More').map((section) => [
            section.label,
            ...names(section.entries),
        ]);

    test('without rows it is the design', () => {
        expect(arrange().map(([label]) => label)).toEqual(design.map(({ label }) => label));
    });

    test('rows set the order, default names stay translated, and other extensions stay last', () => {
        expect(
            arrange(
                category(
                    'Management',
                    row('Backups', '/server/abc/backups', 'cloud-upload'),
                    row('Files', '/server/abc/files')
                ),
                category('Overview', row('Console', '/server/abc'))
            )
        ).toEqual([
            ['server_groups_management', 'Copias', 'Archivos'],
            ['server_groups_overview', 'Consola'],
            ['More', 'Minecraft'],
        ]);
    });

    test('a missing row hides its page, a renamed one renames it, and other links are added', () => {
        expect(arrange(category('Mine', row('Terminal', '/server/abc'), row('Shop', null)))).toEqual([
            ['Mine', 'Terminal', '+Shop'],
            ['More', 'Minecraft'],
        ]);
    });

    test('a page is drawn once and a category without visible links is left out', () => {
        expect(
            arrange(category('A', row('Console', '/server/abc')), category('B', row('Console', '/server/abc')))
        ).toEqual([
            ['A', 'Consola'],
            ['More', 'Minecraft'],
        ]);
    });

    test('only a changed icon replaces the design one', () => {
        const [section] = arrangeServerNavigation(
            items,
            [category('A', row('Console', '/server/abc', 'terminal'), row('Files', '/server/abc/files', 'star'))],
            design,
            'More'
        );

        expect(section?.entries.map((entry) => (entry.kind === 'page' ? entry.icon : ''))).toEqual([null, 'star']);
    });

    test('without rows every page keeps its own name and the design icon', () => {
        const sections = arrangeServerNavigation(items, [], design, 'More');

        expect(sections.map(({ id, icon }) => [id, icon])).toEqual(design.map(({ id }) => [id, null]));
        expect(sections.flatMap(({ entries }) => entries)).toEqual(
            design.flatMap((group) => group.items.map((page) => ({ kind: 'page', page, icon: null })))
        );
    });

    test('a renamed category keeps its own name and icon; a default one takes the caption of the design', () => {
        const mine = category('Mine', row('Console', '/server/abc'));
        const management = category('management', row('Files', '/server/abc/files'));
        const sections = arrangeServerNavigation(items, [mine, management], design, 'More');

        expect(sections.map(({ id, label, icon }) => [id, label, icon])).toEqual([
            [`category-${mine.id}`, 'Mine', 'tag'],
            [`category-${management.id}`, 'server_groups_management', null],
            ['other', 'More', null],
        ]);
    });

    test('a default category whose section the design does not draw keeps its own name', () => {
        const access = category('Access & Logs', row('Shop', null));

        expect(arrangeServerNavigation(items, [access], design, 'More')[0]).toMatchObject({
            label: 'Access & Logs',
            icon: 'tag',
        });
    });

    test('a row for a page this visitor cannot see is not turned into a link', () => {
        expect(arrange(category('A', row('Users', '/server/abc/users'), row('Map', '/server/abc/map')))).toEqual([
            ['A', '+Map'],
            ['More', 'Minecraft'],
        ]);
    });

    test('a page whose screen is gone never takes the place of an external link', () => {
        const gone = { ...item('gone', 'Gone'), destination: { screen: 'gone' } as unknown as NavItem['destination'] };
        const shop = row('Shop', null);

        expect(
            arrangeServerNavigation([gone], [category('A', shop)], [], 'More').map(({ entries }) => entries)
        ).toEqual([[{ kind: 'custom', entry: shop }], [{ kind: 'page', page: gone, icon: null }]]);
    });

    test('no last section when every page has its place', () => {
        expect(arrange(category('A', row('Console', '/server/abc'), row('MC', '/server/abc/mc')))).toEqual([
            ['A', 'Consola', 'MC'],
        ]);
    });
});

describe('the pages the default links cover', () => {
    test.each([
        '/',
        '/account',
        '/account/api',
        '/account/ssh',
        '/account/activity',
        '/server/abc',
        ...['dashboard', 'files', 'databases', 'backups', 'schedules', 'network', 'startup', 'users', 'activity'].map(
            (page) => `/server/abc/${page}`
        ),
        '/server/abc/settings',
    ])('%s', (path) => {
        expect(isManagedPath(path)).toBe(true);
    });

    test.each([null, '', '/panel', '/account/security', '/server/abc/mc', '/x/server/abc', 'toString'])(
        'but not %s',
        (path) => {
            expect(isManagedPath(path)).toBe(false);
        }
    );
});

describe('what a row changes on its page', () => {
    test.each([
        ['the default name and icon', row('Files', '/server/abc/files', 'folder-open'), null, null],
        ['another name', row('Archivos', '/server/abc/files', 'folder-open'), 'Archivos', null],
        ['another icon', row('Files', '/server/abc/files', 'star'), null, 'star'],
        ['no icon', row('Files', '/server/abc/files'), null, null],
        ['a blank name', row('  ', '/server/abc/files'), null, null],
        ['the second default name of the account', row('Profile', '/account'), null, null],
        ['that name on another page', row('Profile', '/account/api'), 'Profile', null],
        ['the default name of another page', row('Files', '/server/abc'), 'Files', null],
        ['a page without a default row', row('Map', '/server/abc/mc', 'map'), 'Map', 'map'],
        ['an external link', row('Shop', null, 'store'), 'Shop', 'store'],
    ])('%s', (_case, changed, label, icon) => {
        expect(rowOverrides(changed)).toEqual({ label, icon });
    });
});

describe('a flat list of pages', () => {
    const pages = [
        { pathname: '/account', page: { label: 'Perfil' } },
        { pathname: '/account/security', page: { label: 'Seguridad' } },
        { pathname: '/account/ssh', page: { label: 'SSH' } },
    ];

    test('follows the rows and keeps a page the defaults do not cover beside its neighbour', () => {
        const { entries, categories } = arrangePages(pages, [
            category('', row('SSH Keys', '/account/ssh')),
            category('', row('Wiki', null)),
            category('', row('Profile', '/account')),
            category('Help', row('Docs', null)),
        ]);

        expect(names(entries)).toEqual(['SSH', '+Wiki', 'Perfil', 'Seguridad']);
        expect(entries[1]?.kind).toBe('custom');
        expect(categories.map(({ label }) => label)).toEqual(['Help']);
    });

    test('hides the page whose row is gone', () => {
        expect(names(arrangePages(pages, [category('', row('Profile', '/account'))]).entries)).toEqual([
            'Perfil',
            'Seguridad',
        ]);
    });

    test('without rows it is the design, with no blocks', () => {
        const arranged = arrangePages(pages, []);

        expect(arranged.entries).toEqual(pages.map(({ page }) => ({ kind: 'page', page, icon: null })));
        expect(arranged.categories).toEqual([]);
    });

    test('a page listed twice keeps its first row, also when a named category lists it', () => {
        const { entries, categories } = arrangePages(pages, [
            category('', row('Mine', '/account')),
            category('', row('Again', '/account')),
            category('Help', row('Third', '/account')),
        ]);

        expect(names(entries)).toEqual(['Mine', 'Seguridad']);
        expect(categories).toEqual([]);
    });

    test('a named category keeps only the links that are not pages', () => {
        const docs = row('Docs', null);
        const { entries, categories } = arrangePages(pages, [category('Help', row('SSH Keys', '/account/ssh'), docs)]);

        expect(names(entries)).toEqual(['Seguridad', 'SSH']);
        expect(categories).toMatchObject([{ label: 'Help', icon: 'tag', links: [docs] }]);
    });

    test('an uncovered page follows the last of the pages before it, or leads when none is drawn', () => {
        const more = [...pages, { pathname: '/account/extra', page: { label: 'Extra' } }];

        expect(
            names(
                arrangePages(more, [
                    category('', row('SSH Keys', '/account/ssh')),
                    category('', row('Wiki', null)),
                    category('', row('Profile', '/account')),
                    category('', row('Docs', null)),
                ]).entries
            )
        ).toEqual(['SSH', '+Wiki', 'Perfil', 'Seguridad', 'Extra', '+Docs']);
        expect(names(arrangePages(more, [category('', row('Wiki', null))]).entries)).toEqual([
            'Seguridad',
            'Extra',
            '+Wiki',
        ]);
    });
});

test('primaryPages pairs each link with its path, or an empty one when it cannot be resolved', () => {
    const link = (destination: object) =>
        ({ id: 'dashboard', label: 'L', destination, exact: true, icon: '' }) as unknown as Parameters<
            typeof primaryPages
        >[0][number];
    const known = link({ to: '/account' });
    const unknown = link({ extension: 'gone', screen: 'x' });

    expect(primaryPages([known, unknown])).toEqual([
        { pathname: '/account', page: known },
        { pathname: '', page: unknown },
    ]);
});
