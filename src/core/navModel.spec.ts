import { describe, expect, test } from 'vitest';
import {
    isPermitted,
    plasmaLinksResponseSchema,
    resolveLinkTarget,
    screenBadgeRules,
    visibleNavigation,
    type PlasmaLink,
} from './navModel';

function link(overrides: Partial<PlasmaLink>): PlasmaLink {
    return {
        id: 1,
        type: 'link',
        scope: 'server',
        label: 'Files',
        url: '/server/$id/files',
        icon: 'folder',
        new_tab: false,
        enabled: true,
        permission: null,
        order: 0,
        badge_text: null,
        badge_background: null,
        badge_color: null,
        badge_icon: null,
        children: [],
        ...overrides,
    };
}

describe('isPermitted (panel semantics)', () => {
    test.each([
        [['*'], 'file.delete', true],
        [['file.read'], 'file.*', true],
        [['database.read'], 'file.*', false],
        [['file.read'], 'file.read', true],
        [['file.read'], 'file.delete', false],
        [[], null, true],
        [[], '', true],
    ] as const)('%j allows %s: %s', (granted, required, expected) => {
        expect(isPermitted(granted, required)).toBe(expected);
    });
});

describe('visibleNavigation', () => {
    const category = link({
        id: 10,
        type: 'dropdown',
        label: 'Management',
        url: '',
        order: 1,
        children: [
            link({ id: 11, label: 'Backups', permission: 'backup.*', order: 2 }),
            link({ id: 12, label: 'Files', permission: 'file.*', order: 1 }),
            link({ id: 13, label: 'Hidden', enabled: false }),
        ],
    });

    test('keeps permitted, enabled children in order and drops empty categories', () => {
        const nav = visibleNavigation([category], 'server', ['file.read']);

        expect(nav).toHaveLength(1);
        expect(nav[0]?.links.map((item) => item.label)).toEqual(['Files']);
        expect(visibleNavigation([category], 'server', ['database.read'])).toEqual([]);
    });

    test('filters by scope and skips badge rows', () => {
        const rows = [
            category,
            link({ id: 20, scope: 'dashboard', label: 'Store', url: 'https://store.test', order: 0 }),
            link({ id: 30, type: 'badge', url: 'plasma-theme:dashboard' }),
        ];

        expect(visibleNavigation(rows, 'dashboard', []).map((entry) => entry.links[0]?.label)).toEqual(['Store']);
        expect(visibleNavigation(rows, 'server', ['*'])).toHaveLength(1);
    });

    test('badge rows hide or label a screen', () => {
        const rules = screenBadgeRules(
            [link({ type: 'badge', url: 'mods:browser', enabled: false, badge_text: 'New' })],
            'server'
        );

        expect(rules.get('mods:browser')).toEqual({
            hidden: true,
            badge: { text: 'New', background: null, color: null, icon: null },
        });
    });
});

describe('plasmaLinksResponseSchema', () => {
    test('skips malformed rows and children instead of failing the menu', () => {
        const parsed = plasmaLinksResponseSchema.parse({
            links: [{ id: 'x' }, { ...link({ id: 2 }), children: [{ nope: true }, link({ id: 3 })] }],
        });

        expect(parsed.links.map((row) => row.id)).toEqual([2]);
        expect(parsed.links[0]?.children.map((row) => row.id)).toEqual([3]);
    });
});

describe('resolveLinkTarget', () => {
    test('server paths take the server id; the overview screen is an extension destination', () => {
        expect(resolveLinkTarget('/server/$id/files', 'a1b2c3d4')).toEqual({
            kind: 'path',
            pathname: '/server/a1b2c3d4/files',
        });
        expect(resolveLinkTarget('/server/$id', 'a1b2c3d4')).toEqual({ kind: 'path', pathname: '/server/a1b2c3d4' });
        expect(resolveLinkTarget('/server/$id/dashboard', 'a1b2c3d4')).toEqual({
            kind: 'screen',
            extension: 'plasma-theme',
            screen: 'dashboard',
            serverId: 'a1b2c3d4',
            fallbackPath: '/server/a1b2c3d4/dashboard',
        });
        expect(resolveLinkTarget('/server/$id/files', null)).toBeNull();
    });

    test('external links are http(s) or mailto only', () => {
        expect(resolveLinkTarget('https://status.test', null)).toEqual({
            kind: 'external',
            href: 'https://status.test',
        });
        expect(resolveLinkTarget('javascript:alert(1)', null)).toBeNull();
        expect(resolveLinkTarget('//evil.test', null)).toBeNull();
        expect(resolveLinkTarget('/account/api', null)).toEqual({ kind: 'path', pathname: '/account/api' });
    });
});
