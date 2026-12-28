import type { SubuserPermissionGroup } from '@pterodactyl/sdk/theme';

/** The first two initials of an email's local part; the fallback when no avatar image loads. */
export function initialsOf(email: string): string {
    const local = email.split('@')[0] ?? email;
    const initials = local
        .split(/[._-]+/)
        .filter((part) => part !== '')
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '');

    return initials.join('') || email.slice(0, 2).toUpperCase();
}

/** The permission groups a subuser holds, ignoring the console connection every subuser has. */
export function permissionGroupsOf(permissions: readonly string[]): readonly string[] {
    const groups: string[] = [];

    for (const permission of permissions) {
        const group = permission.split('.')[0] ?? '';

        if (group !== '' && group !== 'websocket' && !groups.includes(group)) groups.push(group);
    }

    return groups;
}

/** The keys of a group the viewer may change. */
export function editableGroupKeys(group: SubuserPermissionGroup): readonly string[] {
    return group.permissions.filter((permission) => permission.editable).map((permission) => permission.key);
}

/** Adds or removes the chosen permissions, keeping the original order of the selected ones. */
export function setPermissionsSelected(
    selected: readonly string[],
    keys: readonly string[],
    checked: boolean
): readonly string[] {
    if (checked) return [...new Set([...selected, ...keys])];

    const removed = new Set(keys);

    return selected.filter((permission) => !removed.has(permission));
}

/** True when every key is selected, null while only some are (the indeterminate state). */
export function selectionState(selected: readonly string[], keys: readonly string[]): boolean | null {
    if (keys.length === 0) return false;

    const count = keys.filter((key) => selected.includes(key)).length;

    if (count === 0) return false;
    if (count === keys.length) return true;

    return null;
}
