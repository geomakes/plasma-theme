import { describe, expect, test } from 'vitest';
import type { SubuserPermissionGroup } from '@pterodactyl/sdk/theme';
import {
    editableGroupKeys,
    initialsOf,
    permissionGroupsOf,
    selectionState,
    setPermissionsSelected,
} from './permissions';

describe('initialsOf', () => {
    test.each([
        ['alex@example.test', 'A'],
        ['sam.rivera@example.test', 'SR'],
        ['ana_maria-lopez@example.test', 'AM'],
        ['..sam@example.test', 'S'],
        ['_sam..rivera@example.test', 'SR'],
        ['._-@example.test', '._'],
        ['@example.test', '@E'],
        ['', ''],
    ])('reads %j as %j', (email, expected) => {
        expect(initialsOf(email)).toBe(expected);
    });
});

describe('permissionGroupsOf', () => {
    test('names each group once, in order, without the console connection', () => {
        expect(
            permissionGroupsOf(['websocket.connect', 'file.read', 'control.start', 'file.update', '', '.odd'])
        ).toEqual(['file', 'control']);
    });
});

test('editableGroupKeys keeps the permissions the viewer may change', () => {
    const group: SubuserPermissionGroup = {
        name: 'control',
        description: '',
        permissions: [
            { key: 'control.start', label: 'start', description: '', editable: true },
            { key: 'control.stop', label: 'stop', description: '', editable: false },
        ],
    };
    expect(editableGroupKeys(group)).toEqual(['control.start']);
});

describe('setPermissionsSelected', () => {
    test('adds the missing ones after those already selected', () => {
        expect(setPermissionsSelected(['b', 'a'], ['a', 'c'], true)).toEqual(['b', 'a', 'c']);
    });

    test('removes only the given ones', () => {
        expect(setPermissionsSelected(['b', 'a', 'c'], ['a', 'x'], false)).toEqual(['b', 'c']);
    });
});

describe('selectionState', () => {
    test.each([
        ['nothing to select', ['a'], [], false],
        ['none selected', ['x'], ['a', 'b'], false],
        ['some selected', ['a'], ['a', 'b'], null],
        ['all selected', ['x', 'b', 'a'], ['a', 'b'], true],
    ] as const)('%s', (_case, selected, keys, expected) => {
        expect(selectionState(selected, keys)).toBe(expected);
    });
});
