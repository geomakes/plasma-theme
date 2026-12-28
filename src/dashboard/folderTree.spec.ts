import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createTestServer } from '@pterodactyl/sdk/testing';
import { parseServerResource } from './dashboardApi';
import {
    applyOrder,
    flattenFolders,
    folderOfServer,
    reorder,
    serverMatches,
    slugify,
    type ServerFolder,
} from './folderTree';
import {
    dashboardOrderKey,
    orderBucket,
    parseOrderMap,
    readDashboardView,
    readOrderMap,
    writeDashboardView,
    writeOrderMap,
} from './dashboardOrder';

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

const survivalRef = { id: 10, uuid: 'u10', name: 'Survival', sort_order: 0 };
const creativeRef = { id: 11, uuid: 'u11', name: 'Creative', sort_order: 1 };
const smp = folder(2, 'SMP', { parent_id: 1, slug: 'smp', servers: [survivalRef] });
const minecraft = folder(1, 'Minecraft', { slug: 'mc', servers: [creativeRef], children: [smp] });
const rust = folder(3, 'Rust', { slug: 'rust' });
const tree = [minecraft, rust];

function memoryStorage(): Storage {
    const data = new Map<string, string>();
    return {
        get length() {
            return data.size;
        },
        clear: () => data.clear(),
        getItem: (key) => data.get(key) ?? null,
        key: (index) => [...data.keys()][index] ?? null,
        removeItem: (key) => {
            data.delete(key);
        },
        setItem: (key, value) => {
            data.set(key, value);
        },
    };
}

beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { value: memoryStorage(), configurable: true, writable: true });
});

afterEach(() => {
    Object.defineProperty(window, 'localStorage', { value: memoryStorage(), configurable: true, writable: true });
});

describe('folder tree lookups', () => {
    test('slugify produces lowercase link names', () => {
        expect(slugify(' My  SMP!! Server ')).toBe('my-smp-server');
        expect(slugify('---')).toBe('');
        expect(slugify('-Año--2024 -')).toBe('ao-2024');
    });

    test('flattenFolders lists the tree depth-first with each nesting depth', () => {
        expect(flattenFolders(tree).map((choice) => [choice.folder.id, choice.depth])).toEqual([
            [1, 0],
            [2, 1],
            [3, 0],
        ]);
    });

    test('folderOfServer follows the UUID of the folder server refs at any depth', () => {
        expect(folderOfServer(tree, 'u10')?.id).toBe(2);
        expect(folderOfServer(tree, 'u11')?.id).toBe(1);
        expect(folderOfServer(tree, 'missing')).toBeNull();
    });
});

describe('search matching', () => {
    const base = createTestServer({
        name: 'Survival',
        identifier: 'a1b2c3d4',
        uuid: 'a1b2c3d4-0000-4000-8000-000000000001',
        eggTags: ['minecraft'],
    });
    const server = parseServerResource({
        ...base,
        attributes: {
            ...base.attributes,
            relationships: {
                allocations: {
                    object: 'list',
                    data: [
                        {
                            object: 'allocation',
                            attributes: {
                                is_default: true,
                                ip: '203.0.113.10',
                                ip_alias: 'play.example.com',
                                port: 25565,
                            },
                        },
                    ],
                },
            },
        },
    });

    test('matches name, uuid prefix, identifier, internal id, address, alias and port', () => {
        expect(serverMatches(server, 'surv')).toBe(true);
        expect(serverMatches(server, 'SURVIVAL')).toBe(true);
        expect(serverMatches(server, 'a1b2c3d4')).toBe(true);
        expect(serverMatches(server, '203.0.113')).toBe(true);
        expect(serverMatches(server, 'play.example')).toBe(true);
        expect(serverMatches(server, '203.0.113.10:25565')).toBe(true);
        expect(serverMatches(server, ':2556')).toBe(true);
        expect(serverMatches(server, '25565')).toBe(true);
        expect(serverMatches(server, '')).toBe(true);
        expect(serverMatches(server, 'nothing-here')).toBe(false);
    });

    /** Named so that only the address (or the ids) can match the queries below. */
    function serverAt(allocations: unknown, attributes: Record<string, unknown> = {}) {
        const plain = createTestServer({ name: 'Zeta', identifier: 'feedbeef', uuid: 'feedbeef-0000-4000-8000-1' });

        return {
            ...plain,
            attributes: { ...plain.attributes, internal_id: 42, ...attributes, relationships: { allocations } },
        } as unknown as typeof server;
    }

    const allocation = (attributes: Record<string, unknown>) => ({ data: [{ attributes }] });

    test('an identifier or internal id only matches in full, a uuid also by its start', () => {
        const target = serverAt(undefined, { identifier: 'short123' });

        expect(serverMatches(target, 'SHORT123')).toBe(true);
        expect(serverMatches(target, 'short12')).toBe(false);
        expect(serverMatches(target, '42')).toBe(true);
        expect(serverMatches(target, '4')).toBe(false);
        expect(serverMatches(target, 'FEEDBEEF-0000')).toBe(true);
        expect(serverMatches(target, 'beef-0000')).toBe(false);
    });

    test('a port alone needs its colon and matches from its first digit', () => {
        const target = serverAt(allocation({ ip: '10.0.0.7', ip_alias: null, port: 25565 }));

        expect(serverMatches(target, ':255')).toBe(true);
        expect(serverMatches(target, ':565')).toBe(false);
        expect(serverMatches(target, '10.0.0.7:2')).toBe(true);
        expect(serverMatches(target, '10.0.0.8')).toBe(false);
    });

    test('addresses and aliases match whatever their case', () => {
        const target = serverAt(allocation({ ip: 'FE80::1', ip_alias: 'Play.Example.com', port: 1 }));

        expect(serverMatches(target, 'fe80')).toBe(true);
        expect(serverMatches(target, 'PLAY.example')).toBe(true);
    });

    test('ignores the spaces around the query, and an empty one matches everything', () => {
        expect(serverMatches(serverAt(undefined), '  zeta ')).toBe(true);
        expect(serverMatches(serverAt(undefined), '   ')).toBe(true);
    });

    test('a server delivered without relationships matches by name only', () => {
        const { relationships: _relationships, ...attributes } = serverAt(undefined).attributes;
        const bare = { ...serverAt(undefined), attributes } as typeof server;

        expect(serverMatches(bare, 'zeta')).toBe(true);
        expect(serverMatches(bare, '10.0.0.7')).toBe(false);
    });

    test.each([
        ['no allocations', undefined],
        ['a list that is not one', { data: 'x' }],
        ['an entry that is not an object', { data: [null] }],
        ['an entry without attributes', { data: [{}] }],
        ['an address that is not text', allocation({ ip: 7, port: 25565 })],
        ['a port that is not a number', allocation({ ip: '10.0.0.7', port: '25565' })],
    ])('a server with %s is still searchable by name and matches no address', (_case, allocations) => {
        expect(serverMatches(serverAt(allocations), 'zeta')).toBe(true);
        expect(serverMatches(serverAt(allocations), '10.0.0.7')).toBe(false);
        expect(serverMatches(serverAt(allocations), ':25565')).toBe(false);
    });
});

describe('order overlays', () => {
    test('applyOrder puts listed ids first and keeps the rest in API order', () => {
        const items = [{ id: 1 }, { id: 2 }, { id: 3 }];
        expect(applyOrder(items, [3, 1], (item) => item.id).map((item) => item.id)).toEqual([3, 1, 2]);
        expect(applyOrder(items, [9, 2], (item) => item.id).map((item) => item.id)).toEqual([2, 1, 3]);
        expect(applyOrder(items, undefined, (item) => item.id).map((item) => item.id)).toEqual([1, 2, 3]);
        expect(applyOrder(items, [], (item) => item.id).map((item) => item.id)).toEqual([1, 2, 3]);
    });

    test('reorder moves one entry and ignores out-of-range moves', () => {
        expect(reorder([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
        expect(reorder([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
        expect(reorder([1, 2, 3], 1, 1)).toEqual([1, 2, 3]);
        expect(reorder([1, 2, 3], -1, 2)).toEqual([1, 2, 3]);
        expect(reorder([1, 2, 3], 0, 5)).toEqual([1, 2, 3]);
        expect(reorder([1, 2, 3], 0, 3)).toEqual([1, 2, 3]);
        expect(reorder([1, 2, 3], 3, 0)).toEqual([1, 2, 3]);
        expect(reorder([1, 2, 3], 1, -1)).toEqual([1, 2, 3]);
    });

    test.each([
        [1, 1],
        [-1, 2],
        [0, -1],
        [3, 0],
        [0, 3],
    ])('a move from %i to %i keeps the very same list, so nothing re-renders', (from, to) => {
        const items = [1, 2, 3];

        expect(reorder(items, from, to)).toBe(items);
    });

    test('order maps drop malformed entries and parse only id lists', () => {
        expect(parseOrderMap('{"root":[2,1],"folder:2":[3]}')).toEqual({ root: [2, 1], 'folder:2': [3] });
        expect(parseOrderMap('{"root":["x"],"folder:2":[3]}')).toEqual({ 'folder:2': [3] });
        expect(parseOrderMap('{"root":[1, "x"]}')).toEqual({});
        expect(parseOrderMap('[1,2]')).toEqual({});
        expect(parseOrderMap('{broken')).toEqual({});
        expect(parseOrderMap(null)).toEqual({});
    });

    test('persists orders per user and kind under Plasma-prefixed keys, plus the view', () => {
        expect(dashboardOrderKey('user-1', 'servers')).toBe('plasma:user-1:dashboard_servers');
        expect(dashboardOrderKey('user-1', 'folders')).toBe('plasma:user-1:dashboard_folders');
        expect(orderBucket(null)).toBe('root');
        expect(orderBucket(2)).toBe('folder:2');

        writeOrderMap('user-1', 'servers', { root: [2, 1] });
        expect(readOrderMap('user-1', 'servers')).toEqual({ root: [2, 1] });
        expect(readOrderMap('user-2', 'servers')).toEqual({});

        expect(readDashboardView()).toBe('grid');
        writeDashboardView('list');
        expect(readDashboardView()).toBe('list');
        writeDashboardView('grid');
        expect(readDashboardView()).toBe('grid');
    });

    test('a browser that refuses storage keeps the defaults and never throws', () => {
        Object.defineProperty(window, 'localStorage', {
            configurable: true,
            get: () => {
                throw new Error('Storage is blocked');
            },
        });

        expect(readOrderMap('user-1', 'servers')).toEqual({});
        expect(readDashboardView()).toBe('grid');
        expect(() => writeOrderMap('user-1', 'servers', { root: [1] })).not.toThrow();
        expect(() => writeDashboardView('list')).not.toThrow();
    });

    test('a full storage does not break reordering or the view switch', () => {
        const full = memoryStorage();
        full.setItem = () => {
            throw new Error('Quota exceeded');
        };
        Object.defineProperty(window, 'localStorage', { value: full, configurable: true });

        expect(() => writeOrderMap('user-1', 'servers', { root: [1] })).not.toThrow();
        expect(() => writeDashboardView('list')).not.toThrow();
        expect(readDashboardView()).toBe('grid');
    });
});
