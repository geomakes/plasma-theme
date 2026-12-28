import { describe, expect, test } from 'vitest';
import { createTestServer } from '@pterodactyl/sdk/testing';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import type { ServerListItem } from '@pterodactyl/sdk/theme';
import { groupServers } from './dashboardGroups';
import type { ServerFolder } from './folderTree';

const noop = (): void => {};

function serverOf(name: string, id: number): Server {
    const base = createTestServer({ name, identifier: `id-${id}`, uuid: `uuid-${id}` });

    return { ...base, attributes: { ...base.attributes, internal_id: id } };
}

function item(name: string, id: number): ServerListItem {
    const server = serverOf(name, id);

    return {
        identifier: server.attributes.identifier,
        uuid: server.attributes.uuid,
        name,
        description: null,
        address: '127.0.0.1:25565',
        state: {
            kind: 'ready',
            power: 'running',
            cpu: { value: 10, limit: 100, alarm: null },
            memory: { value: 1024, limit: 2048, alarm: null },
            disk: { value: 1024, limit: 4096, alarm: null },
        },
        permissions: { start: true, stop: true, restart: true, console: true },
        actions: { start: noop, stop: noop, restart: noop },
        sending: false,
        server,
    };
}

function folder(id: number, name: string, overrides: Partial<ServerFolder> = {}): ServerFolder {
    return {
        id,
        parent_id: null,
        name,
        slug: null,
        color: '#bd93f9',
        sort_order: 0,
        children: [],
        servers: [],
        server_count: 0,
        ...overrides,
    };
}

function ref(id: number, name: string) {
    return { id, uuid: `uuid-${id}`, name, sort_order: 0 };
}

const survival = item('Survival', 1);
const creative = item('Creative', 2);
const lobby = item('Lobby', 3);
const hardcore = item('Hardcore', 5);

const smp = folder(2, 'SMP', { parent_id: 1, servers: [ref(1, 'Survival')] });
const minecraft = folder(1, 'Minecraft', { servers: [ref(2, 'Creative')], children: [smp] });
const rust = folder(3, 'Rust', { servers: [ref(99, 'Elsewhere')] });
const folders = [minecraft, rust];

describe('groupServers', () => {
    test('nests subfolders under their parent and puts unfiled servers under Ungrouped last', () => {
        const groups = groupServers([survival, creative, lobby], folders, {});

        expect(groups.map((group) => group.key)).toEqual(['folder:1', 'folder:3', 'ungrouped']);
        expect(groups.map((group) => group.label)).toEqual(['Minecraft', 'Rust', null]);
        expect(groups.map((group) => group.kind)).toEqual(['folder', 'folder', 'ungrouped']);

        const minecraftGroup = groups[0];
        expect(minecraftGroup?.servers.map((entry) => entry.name)).toEqual(['Creative']);
        expect(minecraftGroup?.children.map((child) => child.key)).toEqual(['folder:2']);
        expect(minecraftGroup?.children[0]).toMatchObject({
            kind: 'folder',
            label: 'SMP',
            folder: smp,
            children: [],
        });
        expect(minecraftGroup?.children[0]?.servers.map((entry) => entry.name)).toEqual(['Survival']);

        expect(groups[1]).toMatchObject({ servers: [], children: [], label: 'Rust' });
        expect(groups[2]).toMatchObject({ folder: null, label: null, children: [] });
        expect(groups[2]?.servers.map((entry) => entry.name)).toEqual(['Lobby']);
    });

    test('keeps arbitrary nesting as children recursively', () => {
        const deep = folder(5, 'Hardcore', { parent_id: 2, servers: [ref(5, 'Hardcore')] });
        const nested = { ...smp, children: [deep] };
        const parent = { ...minecraft, children: [nested] };

        const groups = groupServers([hardcore], [parent], {});

        expect(groups).toHaveLength(1);
        expect(groups[0]?.servers).toEqual([]);
        expect(groups[0]?.children[0]?.servers).toEqual([]);
        expect(groups[0]?.children[0]?.children[0]).toMatchObject({
            key: 'folder:5',
            kind: 'folder',
            label: 'Hardcore',
            folder: deep,
        });
        expect(groups[0]?.children[0]?.children[0]?.servers.map((entry) => entry.name)).toEqual(['Hardcore']);
    });

    test('overlays the saved sibling order at the root and inside a folder', () => {
        const modded = folder(4, 'Modded', { parent_id: 1, servers: [ref(4, 'Modded')] });
        const branching = [{ ...minecraft, children: [smp, modded] }, rust];
        const groups = groupServers([survival, creative, lobby], branching, {
            root: [3, 1],
            'folder:1': [4, 2],
        });

        expect(groups.map((group) => group.key)).toEqual(['folder:3', 'folder:1', 'ungrouped']);
        expect(groups[1]?.children.map((child) => child.key)).toEqual(['folder:4', 'folder:2']);
    });

    test('keeps empty folders visible and leaves out the built-in group when nothing is unfiled', () => {
        const groups = groupServers([survival, creative], folders, {});

        expect(groups.map((group) => group.key)).toEqual(['folder:1', 'folder:3']);
        expect(groups[1]?.children).toEqual([]);
    });

    test('without folders all servers are one ungrouped group', () => {
        const groups = groupServers([survival, lobby], [], {});

        expect(groups).toHaveLength(1);
        expect(groups[0]).toMatchObject({
            key: 'ungrouped',
            kind: 'ungrouped',
            folder: null,
            label: null,
            children: [],
        });
        expect(groups[0]?.servers.map((entry) => entry.name)).toEqual(['Survival', 'Lobby']);
    });

    test('an empty page has no groups', () => {
        expect(groupServers([], folders, {})).toEqual([]);
    });
});
