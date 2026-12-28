import { FolderOpen, Link2, Terminal } from 'lucide-react';
import { describe, expect, test } from 'vitest';
import type { AdminLink } from '../../../editorApi';
import { LINK_SHAPE, byOrder, fieldsOf, glyphFor, matchesLink, orderWithHidden, permissionLabel } from './linkModel';

const link = (values: Partial<AdminLink> = {}): AdminLink => ({
    id: 1,
    type: 'link',
    scope: 'server',
    label: 'Console',
    url: '/console',
    icon: null,
    new_tab: false,
    enabled: true,
    permission: null,
    order: 0,
    badge_text: null,
    badge_background: null,
    badge_color: null,
    badge_icon: null,
    children: [],
    ...values,
});

describe('orderWithHidden', () => {
    const all = [1, 2, 3, 4, 5].map((id) => link({ id }));

    test('reordered links share the slots they had; the hidden ones keep theirs', () => {
        expect(orderWithHidden(all, [5, 3])).toEqual([1, 2, 5, 4, 3]);
    });

    test('with nothing hidden the new order is the order', () => {
        expect(orderWithHidden(all, [5, 4, 3, 2, 1])).toEqual([5, 4, 3, 2, 1]);
    });
});

test('links sort by order, then by age', () => {
    const links = [link({ id: 3, order: 1 }), link({ id: 2, order: 0 }), link({ id: 1, order: 1 })];

    expect(links.sort(byOrder).map(({ id }) => id)).toEqual([2, 1, 3]);
});

test('the glyph is the chosen icon, or the one of the kind of link', () => {
    expect(glyphFor(link({ icon: 'terminal' }))).toBe(Terminal);
    expect(glyphFor(link({ icon: 'unknown' }))).toBe(Link2);
    expect(glyphFor(link({ type: 'dropdown' }))).toBe(FolderOpen);
});

test('a permission reads as its label, or as itself when it is not on the list', () => {
    expect(permissionLabel(null)).toBeNull();
    expect(permissionLabel('')).toBeNull();
    expect(permissionLabel('file.*')).toBe('Files');
    expect(permissionLabel('mount.read')).toBe('mount.read');
});

test('a search looks at the link and at its children', () => {
    const category = link({ label: 'Tools', children: [link({ label: 'Wiki', permission: 'user.*' })] });

    for (const term of ['tools', 'wiki', 'user.*']) expect(matchesLink(category, term)).toBe(true);
    expect(matchesLink(link({ icon: 'rocket' }), 'rocket')).toBe(true);
    expect(matchesLink(category, 'shop')).toBe(false);
});

test('the writable fields leave out what the server owns', () => {
    expect(fieldsOf(link({ type: 'dropdown', icon: 'key', permission: 'file.*' }))).toEqual({
        type: 'dropdown',
        label: 'Console',
        url: '/console',
        icon: 'key',
        new_tab: false,
        enabled: true,
        permission: 'file.*',
    });
});

test.each([
    ['/store', true],
    ['https://a.example/x', true],
    ['http://a.example', true],
    ['//evil.example', false],
    ['javascript:alert(1)', false],
    ['/with space', false],
    ['store', false],
])('%s is a valid address: %s', (url, valid) => {
    expect(LINK_SHAPE.test(url)).toBe(valid);
});
