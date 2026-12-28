import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { queryClient, toast } from '@pterodactyl/sdk';
import {
    createTestServer,
    createTestServerCard,
    preloadTheme,
    renderView,
    renderWithTheme,
    type RenderedView,
    type TestSlots,
} from '@pterodactyl/sdk/testing';
import { defineTheme, type ServerCardState, type ServerListItem, type ServerListModel } from '@pterodactyl/sdk/theme';
import { setProviderConfig } from '../core/configStore';
import { PanelHostContext, type PanelHost } from '../core/panelHost';
import { dashboardViews } from './index';
import { parseServerResource } from './dashboardApi';
import { resetTestLocale, setTestLocale } from './testI18n';

// `renderView` mounts a view without the Panel's ExtensionMount; the dictionary-backed `useT`.
vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

type Json = Record<string, unknown>;

interface FakeServerRef {
    id: number;
    uuid: string;
    name: string;
    sort_order: number;
}

interface FakeFolder {
    id: number;
    parent_id: number | null;
    name: string;
    slug: string | null;
    color: string;
    sort_order: number;
    children: FakeFolder[];
    servers: FakeServerRef[];
    server_count: number;
}

interface SchemaLike {
    parse: (value: unknown) => unknown;
}

interface GetOptions {
    readonly params?: Readonly<Record<string, string | number | boolean>>;
}

const API = '/api/client/extensions/plasma-theme';
const SURVIVAL_UUID = 'a1b2c3d4-0000-4000-8000-000000000001';
const CREATIVE_UUID = 'e5f6a7b8-0000-4000-8000-000000000002';
const LOBBY_UUID = 'c9d0e1f2-0000-4000-8000-000000000003';

const backend = vi.hoisted(() => ({
    servers: [] as Json[],
    folders: [] as FakeFolder[],
    index: new Map<number, { uuid: string; name: string }>(),
    nextId: 100,
    fail: { servers: false, folders: false, images: false },
    calls: {
        create: [] as Json[],
        update: [] as { id: number; body: Json }[],
        delete: [] as number[],
        add: [] as { folder: number; server: number }[],
        remove: [] as { folder: number; server: number }[],
    },
}));

const requests = vi.hoisted(() => ({ getJson: vi.fn(), sendJson: vi.fn(), sendWithoutBody: vi.fn() }));

vi.mock('../core/api/request', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../core/api/request')>();
    return {
        ...actual,
        getJson: requests.getJson,
        sendJson: requests.sendJson,
        sendWithoutBody: requests.sendWithoutBody,
    };
});

vi.mock('@pterodactyl/sdk', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@pterodactyl/sdk')>();
    return { ...actual, useCurrentUser: () => ({ uuid: 'user-1' }) };
});

const themes = [defineTheme({ views: dashboardViews })];
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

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

/** A folder's toggle is named by everything it shows: name, count and, when closed, the hint. */
const toggleName = (folder: string) => new RegExp(`^${folder} \\d+ (?:servers?|servidor(?:es)?)`);

function fakeFolder(id: number, name: string, overrides: Partial<FakeFolder> = {}): FakeFolder {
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

function allFolders(folders: readonly FakeFolder[] = backend.folders): FakeFolder[] {
    return folders.flatMap((folder) => [folder, ...allFolders(folder.children)]);
}

function findFolder(id: number): FakeFolder | null {
    return allFolders().find((folder) => folder.id === id) ?? null;
}

function filedIds(): number[] {
    return allFolders().flatMap((folder) => folder.servers.map((server) => server.id));
}

function rawServer(name: string, identifier: string, uuid: string, internalId: number, eggUuid: string): Json {
    const base = createTestServer({ name, identifier, uuid, owner: true, permissions: ['*'], eggTags: ['minecraft'] });

    return {
        ...base,
        attributes: {
            ...base.attributes,
            internal_id: internalId,
            description: `${name} world.`,
            node: 'EU 01',
            relationships: {
                egg: { object: 'egg', attributes: { uuid: eggUuid } },
                allocations: {
                    object: 'list',
                    data: [
                        {
                            object: 'allocation',
                            attributes: {
                                is_default: true,
                                ip: '203.0.113.10',
                                ip_alias: null,
                                port: 25565 + internalId,
                            },
                        },
                    ],
                },
            },
        },
    };
}

function setupBackend(): void {
    backend.servers = [
        rawServer('Survival', 'a1b2c3d4', SURVIVAL_UUID, 1, 'egg-mc'),
        rawServer('Creative', 'e5f6a7b8', CREATIVE_UUID, 2, 'egg-mc'),
        rawServer('Lobby', 'c9d0e1f2', LOBBY_UUID, 3, 'egg-lobby'),
    ];
    backend.index = new Map([
        [1, { uuid: SURVIVAL_UUID, name: 'Survival' }],
        [2, { uuid: CREATIVE_UUID, name: 'Creative' }],
        [3, { uuid: LOBBY_UUID, name: 'Lobby' }],
    ]);
    backend.folders = [];
    backend.nextId = 100;
    backend.fail = { servers: false, folders: false, images: false };
    backend.calls = { create: [], update: [], delete: [], add: [], remove: [] };
}

async function fakeGet(url: string, schema: SchemaLike, _options?: GetOptions): Promise<unknown> {
    if (url === '/api/client') {
        if (backend.fail.servers) throw new Error('Server page unavailable');
        const total = backend.servers.length;

        return schema.parse({
            data: backend.servers,
            meta: { pagination: { total, count: total, per_page: 100, current_page: 1, total_pages: 1 } },
        });
    }
    if (url === `${API}/folders`) {
        if (backend.fail.folders) throw new Error('Folders unavailable');

        return schema.parse({ data: backend.folders, server_ids_in_folders: filedIds() });
    }
    if (url === `${API}/egg-images`) {
        if (backend.fail.images) throw new Error('Artwork unavailable');

        return schema.parse({ data: { 'egg-mc': '/art/minecraft.png', 'egg-lobby': '/art/lobby.png' } });
    }
    throw new Error(`Unexpected GET ${url}`);
}

async function fakeSendJson(method: string, url: string, body: Json, schema: SchemaLike): Promise<unknown> {
    if (method === 'post' && url === `${API}/folders`) {
        backend.calls.create.push({ ...body });
        const name = typeof body.name === 'string' ? body.name : '';
        const color = typeof body.color === 'string' ? body.color : '#bd93f9';
        const slug = typeof body.slug === 'string' ? body.slug : null;
        const parentId = typeof body.parent_id === 'number' ? body.parent_id : null;
        const folder = fakeFolder(backend.nextId++, name, { color, slug, parent_id: parentId });
        const parent = parentId === null ? null : findFolder(parentId);
        if (parent === null) backend.folders.push(folder);
        else parent.children.push(folder);

        return schema.parse({ data: folder });
    }

    const folderMatch = /^\/api\/client\/extensions\/plasma-theme\/folders\/(\d+)$/.exec(url);
    if (method === 'put' && folderMatch !== null) {
        const id = Number(folderMatch[1]);
        const folder = findFolder(id);
        if (folder === null) throw new Error(`No folder ${id}`);
        backend.calls.update.push({ id, body: { ...body } });
        if (typeof body.name === 'string') folder.name = body.name;
        if (body.slug === null || typeof body.slug === 'string') folder.slug = body.slug;
        if (typeof body.color === 'string') folder.color = body.color;

        return schema.parse({ data: folder });
    }

    const addMatch = /^\/api\/client\/extensions\/plasma-theme\/folders\/(\d+)\/servers$/.exec(url);
    if (method === 'post' && addMatch !== null) {
        const folderId = Number(addMatch[1]);
        const serverId = typeof body.server_id === 'number' ? body.server_id : -1;
        backend.calls.add.push({ folder: folderId, server: serverId });
        const info = backend.index.get(serverId);
        const folder = findFolder(folderId);
        if (info === undefined || folder === null) throw new Error(`No folder ${folderId} or server ${serverId}`);
        for (const entry of allFolders()) entry.servers = entry.servers.filter((server) => server.id !== serverId);
        folder.servers.push({ id: serverId, uuid: info.uuid, name: info.name, sort_order: folder.servers.length });

        return schema.parse({ success: true });
    }

    throw new Error(`Unexpected ${method} ${url}`);
}

async function fakeSendWithoutBody(method: string, url: string): Promise<void> {
    const folderMatch = /^\/api\/client\/extensions\/plasma-theme\/folders\/(\d+)$/.exec(url);
    if (method === 'delete' && folderMatch !== null) {
        const id = Number(folderMatch[1]);
        backend.calls.delete.push(id);
        const remove = (folders: readonly FakeFolder[]): FakeFolder[] =>
            folders
                .filter((folder) => folder.id !== id)
                .map((folder) => ({ ...folder, children: remove(folder.children) }));
        backend.folders = remove(backend.folders);

        return;
    }

    const removeMatch = /^\/api\/client\/extensions\/plasma-theme\/folders\/(\d+)\/servers\/(\d+)$/.exec(url);
    if (method === 'delete' && removeMatch !== null) {
        const folderId = Number(removeMatch[1]);
        const serverId = Number(removeMatch[2]);
        backend.calls.remove.push({ folder: folderId, server: serverId });
        const folder = findFolder(folderId);
        if (folder !== null) folder.servers = folder.servers.filter((server) => server.id !== serverId);

        return;
    }

    throw new Error(`Unexpected ${method} ${url}`);
}

beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { value: memoryStorage(), configurable: true, writable: true });
    queryClient.clear();
    setProviderConfig({});
    setupBackend();
    requests.getJson
        .mockReset()
        .mockImplementation((url: string, schema: SchemaLike, options?: GetOptions) => fakeGet(url, schema, options));
    requests.sendJson
        .mockReset()
        .mockImplementation((method: string, url: string, body: Json, schema: SchemaLike) =>
            fakeSendJson(method, url, body, schema)
        );
    requests.sendWithoutBody
        .mockReset()
        .mockImplementation((method: string, url: string) => fakeSendWithoutBody(method, url));
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    queryClient.clear();
    setProviderConfig({});
    resetTestLocale();
    Reflect.deleteProperty(window, 'SiteConfiguration');
    vi.restoreAllMocks();
});

function mountList(
    fixture: 'servers' | 'empty' | 'loading' = 'servers',
    options: { readonly slots?: TestSlots; readonly model?: ServerListModel } = {}
): RenderedView {
    const view = renderView('dashboard.serverList', {
        themes,
        fixture,
        ...(options.slots === undefined ? {} : { slots: options.slots }),
        ...(options.model === undefined ? {} : { model: options.model }),
    });
    rendered = view;

    return view;
}

async function waitForArtwork(view: RenderedView): Promise<void> {
    await waitFor(() => expect(view.container.querySelector('img[src="/art/minecraft.png"]')).not.toBeNull());
}

function sectionAt(name: string, level: 2 | 3): HTMLElement {
    const heading = screen.getByRole('heading', { level, name });
    const section = heading.closest('section');
    if (section === null) throw new Error(`No section for ${name}`);

    return section;
}

function sectionOf(name: string): HTMLElement {
    return sectionAt(name, 2);
}

function toggleOf(name: string): HTMLButtonElement {
    const toggle = screen.getByRole('button', { name: toggleName(name) });
    if (!(toggle instanceof HTMLButtonElement)) throw new Error(`${name} toggle is not a button`);

    return toggle;
}

function bodyOf(toggle: HTMLElement): HTMLElement {
    const id = toggle.getAttribute('aria-controls');
    const body = id === null ? null : document.getElementById(id);
    if (body === null) throw new Error(`No folder body for ${toggle.getAttribute('aria-labelledby') ?? 'toggle'}`);

    return body;
}

function openFolderMenu(name: string): HTMLElement {
    const trigger = screen.getByRole('button', { name: `Folder actions for ${name}` });
    fireEvent.click(trigger);

    return screen.getByRole('menu', { name: `Folder actions for ${name}` });
}

function chooseMenuItem(menu: HTMLElement, name: string): void {
    fireEvent.click(within(menu).getByRole('menuitem', { name }));
}

function cardItem(
    name: string,
    internalId: number,
    options: { readonly state?: ServerCardState } = {}
): ServerListItem {
    const server = parseServerResource(rawServer(name, `id${internalId}`, `uuid-${internalId}`, internalId, 'egg-mc'));
    const card = createTestServerCard({
        identifier: server.attributes.identifier,
        uuid: server.attributes.uuid,
        name,
        address: '203.0.113.10:25566',
    });

    return { ...card, ...(options.state === undefined ? {} : { state: options.state }), server };
}

function modelOf(servers: readonly ServerListItem[], overrides: Partial<ServerListModel> = {}): ServerListModel {
    return {
        servers,
        totals: {
            servers: servers.length,
            runningOnPage: servers.filter((item) => item.state.kind === 'ready' && item.state.power === 'running')
                .length,
            offlineOnPage: servers.filter((item) => item.state.kind === 'ready' && item.state.power === 'offline')
                .length,
        },
        loading: false,
        pagination: { total: servers.length, count: servers.length, perPage: 50, currentPage: 1, totalPages: 1 },
        scope: 'mine',
        canViewOthers: false,
        canCreateServers: true,
        actions: { setPage: vi.fn(), setScope: vi.fn() },
        ...overrides,
    };
}

interface FakeTransfer {
    readonly setData: ReturnType<typeof vi.fn>;
    effectAllowed: string;
}

function dragTransfer(): FakeTransfer {
    return { setData: vi.fn(), effectAllowed: '' };
}

function dragTo(source: HTMLElement, target: HTMLElement): void {
    const dataTransfer = dragTransfer();
    fireEvent.dragStart(source, { dataTransfer });
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
}

function serverRows(view: RenderedView): HTMLLIElement[] {
    return Array.from(view.container.querySelectorAll<HTMLLIElement>('li.plasma-server-row'));
}

function rowOf(view: RenderedView, name: string): HTMLLIElement {
    const row = serverRows(view).find((candidate) => within(candidate).queryByRole('link', { name }) !== null);
    if (row === undefined) throw new Error(`No row for ${name}`);

    return row;
}

function rowNames(view: RenderedView): (string | null)[] {
    return serverRows(view).map((row) => within(row).getByRole('heading', { level: 3 }).textContent);
}

function dashboardRoot(view: RenderedView): HTMLElement {
    const root = view.container.querySelector<HTMLElement>('.plasma-dashboard');
    if (root === null) throw new Error('No dashboard root');

    return root;
}

function filterBy(value: string): HTMLInputElement {
    const search = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Filter servers on this page' });
    fireEvent.change(search, { target: { value } });

    return search;
}

async function openMoveDialog(server: string): Promise<HTMLElement> {
    fireEvent.click(screen.getByRole('button', { name: `Actions for ${server}` }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Move to folder' }));

    return screen.findByRole('dialog', { name: `Move ${server}` });
}

/** The Theme Editor preview's host: it draws the page without the panel's own views or slots. */
function previewHost(): PanelHost {
    return {
        pathname: '/',
        window,
        scheme: 'dark',
        user: { uuid: 'preview-user' } as PanelHost['user'],
        server: undefined,
        resources: {} as PanelHost['resources'],
        views: {},
        slots: {},
    };
}

describe('dashboard.serverList', () => {
    test('renders the Stitch heading, counts, cards and every required slot', async () => {
        const view = mountList('servers', {
            slots: {
                'dashboard.before': () => <span>before-slot</span>,
                'dashboard.after': () => <span>after-slot</span>,
                'dashboard.serverRow.before': ({ data }) => <span>row-before-{data.attributes.name}</span>,
                'dashboard.serverRow.after': ({ data }) => <span>row-after-{data.attributes.name}</span>,
                'dashboard.serverRow.metrics.after': ({ data }) => <span>metrics-after-{data.attributes.name}</span>,
                'dashboard.serverRow.name.after': ({ data }) => <span>name-after-{data.attributes.name}</span>,
            },
        });

        expect(screen.getByRole('heading', { level: 1, name: 'Servers' })).not.toBeNull();
        expect(screen.getByText('3 servers · 1 running')).not.toBeNull();
        expect(screen.getByText('before-slot')).not.toBeNull();
        expect(screen.getByText('after-slot')).not.toBeNull();
        expect(screen.getByText('row-before-Survival')).not.toBeNull();
        expect(screen.getByText('row-after-Lobby')).not.toBeNull();
        expect(screen.getByText('metrics-after-Survival')).not.toBeNull();
        expect(screen.getByText('metrics-after-Lobby')).not.toBeNull();
        expect(screen.getAllByText(/^name-after-/)).toHaveLength(3);
        expect(view.container.querySelectorAll('[data-plasma-server-card="card"]')).toHaveLength(3);
        expect(screen.getByRole('link', { name: 'Survival' }).getAttribute('href')).toBe('/server/a1b2c3d4');
        const ungrouped = sectionOf('Ungrouped');
        expect(within(ungrouped).getByText('3 servers')).not.toBeNull();
        expect(within(ungrouped).getByText('· Servers not filed in a folder')).not.toBeNull();
        const ungroupedHeader = ungrouped.querySelector<HTMLElement>('.plasma-folder-head');
        if (ungroupedHeader === null) throw new Error('No Ungrouped header');
        expect(within(ungroupedHeader).queryByRole('button')).toBeNull();
        expect(within(ungroupedHeader).queryByRole('menu')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Mine' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Others' })).toBeNull();
        expect(view.container.textContent).not.toContain('Others');
        expect(screen.queryByRole('button', { name: 'Collapse all' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Expand all' })).toBeNull();
        expect(screen.getByRole('button', { name: 'New folder' })).not.toBeNull();
        await waitForArtwork(view);
    });

    test('switches grid and list views and remembers the choice on this device', () => {
        const view = mountList();
        const root = view.container.querySelector<HTMLElement>('.plasma-dashboard');
        if (root === null) throw new Error('No dashboard root');

        expect(root.getAttribute('data-plasma-view')).toBe('grid');
        fireEvent.click(screen.getByRole('button', { name: 'List view' }));
        expect(root.getAttribute('data-plasma-view')).toBe('list');
        expect(window.localStorage.getItem('plasma_dashboard_view')).toBe('list');
        fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
        expect(root.getAttribute('data-plasma-view')).toBe('grid');
        expect(screen.getByRole('button', { name: 'Grid view' }).getAttribute('aria-pressed')).toBe('true');
    });

    test('groups servers by the Plasma folders, keeps empty folders visible and puts unfiled servers under Ungrouped', async () => {
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
            fakeFolder(2, 'Arena & PvP', {
                servers: [{ id: 1, uuid: SURVIVAL_UUID, name: 'Survival', sort_order: 0 }],
            }),
            fakeFolder(3, 'Empty'),
        ];
        mountList('servers');

        const minecraft = await screen.findByRole('heading', { level: 2, name: 'Minecraft' });
        expect(minecraft).not.toBeNull();
        expect(within(sectionOf('Minecraft')).getByRole('link', { name: 'Creative' })).not.toBeNull();
        expect(within(sectionOf('Minecraft')).getByText('1 server')).not.toBeNull();
        expect(within(sectionOf('Arena & PvP')).getByRole('link', { name: 'Survival' })).not.toBeNull();
        expect(within(sectionOf('Empty')).getByText('0 servers')).not.toBeNull();
        expect(within(sectionOf('Ungrouped')).getByRole('link', { name: 'Lobby' })).not.toBeNull();
        expect(within(sectionOf('Ungrouped')).getByText('1 server')).not.toBeNull();

        const actions = screen.getByRole('button', { name: 'Folder actions for Minecraft' });
        expect(actions.getAttribute('aria-haspopup')).toBe('menu');
        expect(actions.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('menu')).toBeNull();
        fireEvent.click(actions);
        const menu = screen.getByRole('menu', { name: 'Folder actions for Minecraft' });
        expect(
            within(menu)
                .getAllByRole('menuitem')
                .map((item) => item.textContent)
        ).toEqual(['New subfolder', 'Rename folder', 'Delete folder']);
        expect(within(menu).getAllByRole('separator')).toHaveLength(1);
        expect(actions.getAttribute('aria-expanded')).toBe('true');
        fireEvent.mouseDown(document.body);
        expect(screen.queryByRole('menu')).toBeNull();
        expect(actions.getAttribute('aria-expanded')).toBe('false');

        const emptyHeader = sectionOf('Empty').querySelector<HTMLElement>('.plasma-folder-head');
        if (emptyHeader === null) throw new Error('No Empty header');
        expect(within(emptyHeader).getByRole('button', { name: 'Folder actions for Empty' })).not.toBeNull();
        const ungroupedHeader = sectionOf('Ungrouped').querySelector<HTMLElement>('.plasma-folder-head');
        if (ungroupedHeader === null) throw new Error('No Ungrouped header');
        expect(within(ungroupedHeader).queryByRole('button')).toBeNull();
        expect(within(ungroupedHeader).queryByRole('menu')).toBeNull();
    });

    test('a folder icon wears the colour chosen for the folder, open or closed, and follows a change', async () => {
        backend.folders = [
            fakeFolder(901, 'Green', {
                color: '#50fa7b',
                children: [fakeFolder(902, 'Pink', { color: '#ff79c6', parent_id: 901 })],
            }),
        ];
        mountList('servers');
        await screen.findByRole('heading', { level: 2, name: 'Green' });
        const colours = () =>
            [...document.querySelectorAll<HTMLElement>('[data-plasma-folder-colour]')].map(({ style }) => style.color);

        const before = colours();
        expect(before).toEqual(['rgb(80, 250, 123)', 'rgb(255, 121, 198)']);
        fireEvent.click(screen.getByRole('button', { name: toggleName('Green') }));
        expect(colours()).toEqual(before);

        fireEvent.click(screen.getByRole('button', { name: 'Folder actions for Green' }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Rename folder' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: /#036a96/ }));
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
        await waitFor(() => expect(colours()[0]).toBe('rgb(3, 106, 150)'));
    });

    test('renders subfolders inside the parent body, collapsed by default with their own heading and menu', async () => {
        const child = fakeFolder(2, 'SMP', {
            parent_id: 1,
            color: '#50fa7b',
            servers: [{ id: 1, uuid: SURVIVAL_UUID, name: 'Survival', sort_order: 0 }],
        });
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
                children: [child],
            }),
        ];
        mountList('servers');

        const parentToggle = await screen.findByRole('button', { name: toggleName('Minecraft') });
        expect(parentToggle.getAttribute('aria-expanded')).toBe('true');
        expect(bodyOf(parentToggle).hidden).toBe(false);

        const parent = sectionOf('Minecraft');
        const parentHeading = within(parent).getByRole('heading', { level: 2, name: 'Minecraft' });
        expect(parent.getAttribute('aria-labelledby')).toBe(parentHeading.id);
        expect(parentToggle.contains(parentHeading)).toBe(true);
        expect(parentToggle.getAttribute('aria-controls')).toBe(bodyOf(parentToggle).id);
        // The name says all the button shows, so voice control can use any of it.
        expect(parentToggle.textContent).toBe('Minecraft1 server');
        expect(parentToggle.querySelector('.folder-chevron')?.classList.contains('-rotate-90')).toBe(false);
        expect(parentToggle.querySelector('.folder-chevron')?.classList.contains('lucide-chevron-down')).toBe(true);
        expect(parentToggle.querySelector('.folder-icon')?.classList.contains('lucide-folder-open')).toBe(true);
        // The folder's own colour, not the theme's primary one.
        expect(parentToggle.querySelector<HTMLElement>('[data-plasma-folder-colour]')?.style.color).toBe(
            'rgb(189, 147, 249)'
        );
        expect(within(parentToggle).queryByText('· Hidden')).toBeNull();

        const childHeading = within(parent).getByRole('heading', { level: 3, name: 'SMP' });
        const childSection = childHeading.closest('section');
        if (childSection === null) throw new Error('No nested section');
        expect(parent.contains(childSection)).toBe(true);
        const guide = childSection.parentElement;
        expect(guide?.className).toContain('pl-lg');
        expect(guide?.className).toContain('border-l');

        const childToggle = within(childSection).getByRole('button', { name: toggleName('SMP') });
        expect(childToggle.getAttribute('aria-expanded')).toBe('false');
        expect(bodyOf(childToggle).hidden).toBe(true);
        expect(childHeading.closest('button')).toBe(childToggle);
        expect(childSection.getAttribute('aria-labelledby')).toBe(childHeading.id);
        expect(within(childSection).getByText('1 server')).not.toBeNull();
        expect(within(childToggle).getByText('· Hidden')).not.toBeNull();
        expect(childToggle.querySelector('.folder-chevron')?.classList.contains('-rotate-90')).toBe(true);
        expect(childToggle.querySelector('.folder-icon')?.classList.contains('lucide-folder')).toBe(true);
        expect(childToggle.querySelector<HTMLElement>('[data-plasma-folder-colour]')?.style.color).toBe(
            'rgb(80, 250, 123)'
        );
        expect(within(childSection).queryByRole('link', { name: 'Survival' })).toBeNull();

        // The nested menu offers Rename and Delete only.
        fireEvent.click(within(childSection).getByRole('button', { name: 'Folder actions for SMP' }));
        const childMenu = screen.getByRole('menu', { name: 'Folder actions for SMP' });
        expect(
            within(childMenu)
                .getAllByRole('menuitem')
                .map((item) => item.textContent)
        ).toEqual(['Rename folder', 'Delete folder']);
        fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });

        fireEvent.click(childToggle);
        expect(childToggle.getAttribute('aria-expanded')).toBe('true');
        expect(bodyOf(childToggle).hidden).toBe(false);
        expect(within(childSection).getByRole('link', { name: 'Survival' })).not.toBeNull();
        expect(within(childToggle).queryByText('· Hidden')).toBeNull();
        expect(childToggle.querySelector('.folder-chevron')?.classList.contains('-rotate-90')).toBe(false);
        expect(childToggle.querySelector('.folder-icon')?.classList.contains('lucide-folder-open')).toBe(true);
        expect(childToggle.querySelector<HTMLElement>('[data-plasma-folder-colour]')?.style.color).toBe(
            'rgb(80, 250, 123)'
        );

        // Collapsing the parent hides the whole nested subtree and marks the folder Hidden.
        fireEvent.click(parentToggle);
        expect(parentToggle.getAttribute('aria-expanded')).toBe('false');
        expect(bodyOf(parentToggle).hidden).toBe(true);
        expect(within(parent).queryByRole('heading', { level: 3, name: 'SMP' })).toBeNull();
        expect(within(parentToggle).getByText('· Hidden')).not.toBeNull();
        expect(parentToggle.querySelector('.folder-chevron')?.classList.contains('-rotate-90')).toBe(true);
        expect(parentToggle.querySelector('.folder-icon')?.classList.contains('lucide-folder')).toBe(true);
    });

    test('Collapse all closes every folder including nested ones, and Expand all opens them again', async () => {
        const child = fakeFolder(2, 'Hardcore', {
            parent_id: 1,
            servers: [{ id: 1, uuid: SURVIVAL_UUID, name: 'Survival', sort_order: 0 }],
        });
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
                children: [child],
            }),
        ];
        mountList('servers');

        const collapseAll = await screen.findByRole('button', { name: 'Collapse all' });
        expect(collapseAll.querySelector('svg')?.classList.contains('lucide-chevrons-down-up')).toBe(true);
        const minecraftToggle = toggleOf('Minecraft');
        const hardcoreToggle = toggleOf('Hardcore');
        expect(minecraftToggle.getAttribute('aria-expanded')).toBe('true');
        expect(hardcoreToggle.getAttribute('aria-expanded')).toBe('false');
        expect(bodyOf(hardcoreToggle).hidden).toBe(true);

        fireEvent.click(collapseAll);
        expect(minecraftToggle.getAttribute('aria-expanded')).toBe('false');
        expect(hardcoreToggle.getAttribute('aria-expanded')).toBe('false');
        expect(bodyOf(minecraftToggle).hidden).toBe(true);
        expect(bodyOf(hardcoreToggle).hidden).toBe(true);
        expect(screen.queryByRole('link', { name: 'Creative' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'Survival' })).toBeNull();
        const expandAll = screen.getByRole('button', { name: 'Expand all' });
        expect(expandAll.querySelector('svg')?.classList.contains('lucide-chevrons-up-down')).toBe(true);

        fireEvent.click(expandAll);
        expect(
            screen
                .getByRole('button', { name: 'Collapse all' })
                .querySelector('svg')
                ?.classList.contains('lucide-chevrons-down-up')
        ).toBe(true);
        expect(minecraftToggle.getAttribute('aria-expanded')).toBe('true');
        expect(hardcoreToggle.getAttribute('aria-expanded')).toBe('true');
        expect(bodyOf(hardcoreToggle).hidden).toBe(false);
        expect(screen.getByRole('link', { name: 'Creative' })).not.toBeNull();
        expect(screen.getByRole('link', { name: 'Survival' })).not.toBeNull();

        // Any expanded folder keeps Collapse all; collapsing them all brings Expand all back.
        fireEvent.click(hardcoreToggle);
        expect(hardcoreToggle.getAttribute('aria-expanded')).toBe('false');
        expect(screen.getByRole('button', { name: 'Collapse all' })).not.toBeNull();
        fireEvent.click(minecraftToggle);
        expect(minecraftToggle.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('link', { name: 'Creative' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Expand all' })).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
        expect(minecraftToggle.getAttribute('aria-expanded')).toBe('true');
        expect(hardcoreToggle.getAttribute('aria-expanded')).toBe('true');
    });

    test('collapses folders in list view too', async () => {
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
        ];
        const view = mountList('servers');
        fireEvent.click(screen.getByRole('button', { name: 'List view' }));
        expect(view.container.querySelector('.plasma-dashboard')?.getAttribute('data-plasma-view')).toBe('list');

        const toggle = await screen.findByRole('button', { name: toggleName('Minecraft') });
        fireEvent.click(toggle);
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(bodyOf(toggle).hidden).toBe(true);
        expect(screen.queryByRole('link', { name: 'Creative' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Expand all' })).not.toBeNull();
    });

    test('folder kebab menu is keyboard accessible and closes on Escape, outside press and Tab', async () => {
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
        ];
        mountList('servers');
        const trigger = await screen.findByRole('button', { name: 'Folder actions for Minecraft' });
        expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('menu')).toBeNull();

        fireEvent.click(trigger);
        const menu = screen.getByRole('menu', { name: 'Folder actions for Minecraft' });
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(trigger.getAttribute('aria-controls')).toBe(menu.id);
        const items = within(menu).getAllByRole('menuitem');
        expect(items.map((item) => item.textContent)).toEqual(['New subfolder', 'Rename folder', 'Delete folder']);
        expect(items.every((item) => item.tabIndex === -1)).toBe(true);
        expect(document.activeElement).toBe(items[0]);

        fireEvent.keyDown(menu, { key: 'ArrowDown' });
        expect(document.activeElement).toBe(items[1]);
        fireEvent.keyDown(menu, { key: 'End' });
        expect(document.activeElement).toBe(items[2]);
        fireEvent.keyDown(menu, { key: 'Home' });
        expect(document.activeElement).toBe(items[0]);
        fireEvent.keyDown(menu, { key: 'ArrowUp' });
        expect(document.activeElement).toBe(items[2]);
        fireEvent.keyDown(menu, { key: 'ArrowDown' });
        expect(document.activeElement).toBe(items[0]);

        fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
        expect(screen.queryByRole('menu')).toBeNull();
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(trigger);

        fireEvent.click(trigger);
        expect(screen.getByRole('menu')).not.toBeNull();
        fireEvent.mouseDown(document.body);
        expect(screen.queryByRole('menu')).toBeNull();
        expect(trigger.getAttribute('aria-expanded')).toBe('false');

        fireEvent.click(trigger);
        const first = within(screen.getByRole('menu')).getAllByRole('menuitem')[0];
        if (first === undefined) throw new Error('No first menu item');
        fireEvent.keyDown(first, { key: 'Tab' });
        expect(screen.queryByRole('menu')).toBeNull();

        fireEvent.click(trigger);
        fireEvent.click(trigger);
        expect(screen.queryByRole('menu')).toBeNull();
        expect(trigger.getAttribute('aria-expanded')).toBe('false');

        fireEvent.keyDown(trigger, { key: 'ArrowDown' });
        expect(document.activeElement).toBe(within(screen.getByRole('menu')).getAllByRole('menuitem')[0]);
        fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
        expect(document.activeElement).toBe(trigger);
        fireEvent.keyDown(trigger, { key: 'ArrowUp' });
        expect(document.activeElement).toBe(within(screen.getByRole('menu')).getAllByRole('menuitem')[2]);
    });

    test('creates nested folders from the kebab menu, opens the parent, and renames and deletes from the subfolder menu', async () => {
        mountList('servers');
        fireEvent.click(await screen.findByRole('button', { name: 'New folder' }));

        const createDialog = await screen.findByRole('dialog');
        fireEvent.change(within(createDialog).getByLabelText('Name'), { target: { value: 'SMP' } });
        fireEvent.click(within(createDialog).getByRole('button', { name: 'Create folder' }));

        await waitFor(() => expect(backend.calls.create).toHaveLength(1));
        expect(backend.calls.create[0]).toMatchObject({ name: 'SMP', slug: null, color: '#bd93f9', parent_id: null });
        expect(await screen.findByRole('heading', { level: 2, name: 'SMP' })).not.toBeNull();

        // Collapse SMP, then create a subfolder from its menu: the parent reopens to reveal it.
        const smpToggle = toggleOf('SMP');
        fireEvent.click(smpToggle);
        expect(smpToggle.getAttribute('aria-expanded')).toBe('false');
        chooseMenuItem(openFolderMenu('SMP'), 'New subfolder');
        const subDialog = await screen.findByRole('dialog');
        fireEvent.change(within(subDialog).getByLabelText('Name'), { target: { value: 'Sub' } });
        fireEvent.click(within(subDialog).getByRole('button', { name: 'Create folder' }));

        await waitFor(() => expect(backend.calls.create).toHaveLength(2));
        expect(backend.calls.create[1]).toMatchObject({ name: 'Sub', parent_id: 100 });
        expect(await screen.findByRole('heading', { level: 3, name: 'Sub' })).not.toBeNull();
        expect(toggleOf('SMP').getAttribute('aria-expanded')).toBe('true');

        // The new subfolder starts collapsed.
        const subToggle = toggleOf('Sub');
        expect(subToggle.getAttribute('aria-expanded')).toBe('false');
        expect(bodyOf(subToggle).hidden).toBe(true);

        chooseMenuItem(openFolderMenu('Sub'), 'Rename folder');
        const editDialog = await screen.findByRole('dialog');
        expect(within(editDialog).getByLabelText<HTMLInputElement>('Name').value).toBe('Sub');
        fireEvent.change(within(editDialog).getByLabelText('Name'), { target: { value: 'Renamed' } });
        fireEvent.click(within(editDialog).getByRole('button', { name: 'Save' }));

        await waitFor(() => expect(backend.calls.update).toHaveLength(1));
        expect(backend.calls.update[0]).toEqual({ id: 101, body: { name: 'Renamed', slug: null, color: '#bd93f9' } });
        expect(await screen.findByRole('heading', { level: 3, name: 'Renamed' })).not.toBeNull();

        chooseMenuItem(openFolderMenu('Renamed'), 'Delete folder');
        const confirm = await screen.findByRole('dialog');
        expect(within(confirm).getByText('Delete Renamed?')).not.toBeNull();
        fireEvent.click(within(confirm).getByRole('button', { name: 'Delete folder' }));

        await waitFor(() => expect(backend.calls.delete).toEqual([101]));
        await waitFor(() => expect(screen.queryByRole('heading', { level: 3, name: 'Renamed' })).toBeNull());
        expect(sectionOf('SMP')).not.toBeNull();
    });

    test('keeps a collapsed folder closed across folder refetches and forgets folders that vanished', async () => {
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
        ];
        mountList('servers');
        const minecraftToggle = await screen.findByRole('button', { name: toggleName('Minecraft') });
        fireEvent.click(minecraftToggle);
        expect(minecraftToggle.getAttribute('aria-expanded')).toBe('false');

        fireEvent.click(screen.getByRole('button', { name: 'New folder' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Fresh' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Create folder' }));

        expect(await screen.findByRole('heading', { level: 2, name: 'Fresh' })).not.toBeNull();
        expect(toggleOf('Minecraft').getAttribute('aria-expanded')).toBe('false');
        expect(bodyOf(toggleOf('Minecraft')).hidden).toBe(true);
        expect(toggleOf('Fresh').getAttribute('aria-expanded')).toBe('true');

        // Delete Minecraft: its toggle state is dropped, so a new folder reusing the id starts open.
        chooseMenuItem(openFolderMenu('Minecraft'), 'Delete folder');
        const confirm = await screen.findByRole('dialog');
        fireEvent.click(within(confirm).getByRole('button', { name: 'Delete folder' }));
        await waitFor(() => expect(screen.queryByRole('heading', { level: 2, name: 'Minecraft' })).toBeNull());

        backend.nextId = 1;
        fireEvent.click(screen.getByRole('button', { name: 'New folder' }));
        const reuseDialog = await screen.findByRole('dialog');
        fireEvent.change(within(reuseDialog).getByLabelText('Name'), { target: { value: 'Reused' } });
        fireEvent.click(within(reuseDialog).getByRole('button', { name: 'Create folder' }));
        expect(await screen.findByRole('heading', { level: 2, name: 'Reused' })).not.toBeNull();
        expect(toggleOf('Reused').getAttribute('aria-expanded')).toBe('true');
        expect(bodyOf(toggleOf('Reused')).hidden).toBe(false);
    });

    test('search reveals matching servers inside collapsed folders and restores the toggles when cleared', async () => {
        const child = fakeFolder(2, 'Hardcore', {
            parent_id: 1,
            servers: [{ id: 1, uuid: SURVIVAL_UUID, name: 'Survival', sort_order: 0 }],
        });
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
                children: [child],
            }),
        ];
        mountList('servers');
        const minecraftToggle = await screen.findByRole('button', { name: toggleName('Minecraft') });
        fireEvent.click(minecraftToggle);
        expect(minecraftToggle.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('heading', { level: 3, name: 'Hardcore' })).toBeNull();

        const search = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Filter servers on this page' });
        fireEvent.change(search, { target: { value: 'Survival' } });
        expect(screen.getByRole('link', { name: 'Survival' })).not.toBeNull();
        expect(screen.queryByRole('link', { name: 'Creative' })).toBeNull();
        expect(minecraftToggle.getAttribute('aria-expanded')).toBe('true');
        expect(toggleOf('Hardcore').getAttribute('aria-expanded')).toBe('true');
        expect(within(sectionOf('Minecraft')).getByText('1 server')).not.toBeNull();
        expect(screen.getByText('1 of 3 servers · 1 running')).not.toBeNull();

        fireEvent.change(search, { target: { value: 'Creative' } });
        expect(screen.getByRole('link', { name: 'Creative' })).not.toBeNull();
        expect(screen.queryByRole('heading', { level: 3, name: 'Hardcore' })).toBeNull();
        expect(screen.getByText('1 of 3 servers · 0 running')).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Clear filter' }));
        expect(search.value).toBe('');
        expect(screen.queryByRole('link', { name: 'Creative' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'Survival' })).toBeNull();
        expect(screen.queryByRole('heading', { level: 3, name: 'Hardcore' })).toBeNull();
        const restored = screen.getByRole('button', { name: toggleName('Minecraft') });
        expect(restored).toBe(minecraftToggle);
        expect(restored.getAttribute('aria-expanded')).toBe('false');
        expect(restored.querySelector('.folder-icon')?.classList.contains('lucide-folder')).toBe(true);
        fireEvent.click(restored);
        expect(screen.getByRole('link', { name: 'Creative' })).not.toBeNull();
        expect(screen.queryByRole('link', { name: 'Survival' })).toBeNull();
    });

    test('drags a server out of an open nested folder into another folder and highlights the drop target', async () => {
        const child = fakeFolder(2, 'Hardcore', {
            parent_id: 1,
            servers: [{ id: 1, uuid: SURVIVAL_UUID, name: 'Survival', sort_order: 0 }],
        });
        backend.folders = [
            fakeFolder(1, 'Minecraft', { children: [child] }),
            fakeFolder(3, 'Rust', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
        ];
        const view = mountList('servers');
        await screen.findByRole('heading', { level: 3, name: 'Hardcore' });
        fireEvent.click(screen.getByRole('button', { name: toggleName('Hardcore') }));
        const survivalRow = Array.from(view.container.querySelectorAll<HTMLLIElement>('li.plasma-server-row')).find(
            (row) => row.textContent?.includes('Survival') === true
        );
        if (survivalRow === undefined) throw new Error('No Survival row');
        const rust = sectionOf('Rust');

        const transfer = { setData: vi.fn(), effectAllowed: '' };
        fireEvent.dragStart(survivalRow, { dataTransfer: transfer });
        fireEvent.dragOver(rust, { dataTransfer: transfer });
        expect(rust.getAttribute('data-plasma-over')).toBe('true');
        expect(sectionAt('Hardcore', 3).getAttribute('data-plasma-over')).toBeNull();
        fireEvent.drop(rust, { dataTransfer: transfer });

        await waitFor(() => expect(backend.calls.add).toEqual([{ folder: 3, server: 1 }]));
        await waitFor(() => expect(within(sectionOf('Rust')).getByRole('link', { name: 'Survival' })).not.toBeNull());
        expect(within(sectionOf('Rust')).getByText('2 servers')).not.toBeNull();
        expect(within(sectionAt('Hardcore', 3)).queryByRole('link', { name: 'Survival' })).toBeNull();
    });

    test('moves a server into a folder and back to Ungrouped through the card menu and Move dialog', async () => {
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
        ];
        const view = mountList('servers');
        await waitForArtwork(view);
        await screen.findByRole('heading', { level: 2, name: 'Minecraft' });

        fireEvent.click(screen.getByRole('button', { name: 'Actions for Survival' }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Move to folder' }));
        const moveDialog = await screen.findByRole('dialog');
        expect(within(moveDialog).getByText('Move Survival')).not.toBeNull();
        fireEvent.click(within(moveDialog).getByRole('button', { name: 'Minecraft' }));
        fireEvent.click(within(moveDialog).getByRole('button', { name: 'Move' }));

        await waitFor(() => expect(backend.calls.add).toEqual([{ folder: 1, server: 1 }]));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await waitFor(() =>
            expect(within(sectionOf('Minecraft')).getByRole('link', { name: 'Survival' })).not.toBeNull()
        );
        expect(within(sectionOf('Minecraft')).getByText('2 servers')).not.toBeNull();
        expect(within(sectionOf('Ungrouped')).queryByRole('link', { name: 'Survival' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Actions for Survival' }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Move to folder' }));
        const backDialog = await screen.findByRole('dialog');
        fireEvent.click(within(backDialog).getByRole('button', { name: 'Ungrouped' }));
        fireEvent.click(within(backDialog).getByRole('button', { name: 'Move' }));

        await waitFor(() => expect(backend.calls.remove).toEqual([{ folder: 1, server: 1 }]));
        await waitFor(() =>
            expect(within(sectionOf('Ungrouped')).getByRole('link', { name: 'Survival' })).not.toBeNull()
        );
        expect(within(sectionOf('Minecraft')).queryByRole('link', { name: 'Survival' })).toBeNull();
    });

    test('reorders servers within a group by drag and drop and stores the order per user', async () => {
        const view = mountList('servers', {
            model: modelOf([cardItem('Alpha', 1), cardItem('Beta', 2), cardItem('Gamma', 3)]),
        });
        const rows = Array.from(view.container.querySelectorAll<HTMLLIElement>('li.plasma-server-row'));
        expect(rows).toHaveLength(3);
        const first = rows[0];
        const last = rows[2];
        if (first === undefined || last === undefined) throw new Error('Expected three server rows');

        const transfer = { setData: vi.fn(), effectAllowed: '' };
        fireEvent.dragStart(first, { dataTransfer: transfer });
        fireEvent.dragOver(last, { dataTransfer: transfer });
        fireEvent.drop(last, { dataTransfer: transfer });

        await waitFor(() =>
            expect(window.localStorage.getItem('plasma:user-1:dashboard_servers')).toBe('{"root":[2,3,1]}')
        );
        const order = screen
            .getAllByRole('link')
            .map((link) => link.textContent?.trim() ?? '')
            .filter((name) => name === 'Alpha' || name === 'Beta' || name === 'Gamma');
        expect(order).toEqual(['Beta', 'Gamma', 'Alpha']);
    });

    test('files a dragged server into a folder group and keeps the refresh', async () => {
        backend.folders = [fakeFolder(1, 'Minecraft')];
        backend.index.set(2, { uuid: 'uuid-2', name: 'Beta' });
        const view = mountList('servers', {
            model: modelOf([cardItem('Alpha', 1), cardItem('Beta', 2), cardItem('Gamma', 3)]),
        });
        await screen.findByRole('heading', { level: 2, name: 'Minecraft' });
        const betaRow = Array.from(view.container.querySelectorAll<HTMLLIElement>('li.plasma-server-row')).find(
            (row) => row.textContent?.includes('Beta') === true
        );
        if (betaRow === undefined) throw new Error('No Beta row');
        const minecraft = sectionOf('Minecraft');

        const transfer = { setData: vi.fn(), effectAllowed: '' };
        fireEvent.dragStart(betaRow, { dataTransfer: transfer });
        fireEvent.dragOver(minecraft, { dataTransfer: transfer });
        expect(minecraft.getAttribute('data-plasma-over')).toBe('true');
        expect(minecraft.querySelector('.plasma-folder-head')).not.toBeNull();
        fireEvent.drop(minecraft, { dataTransfer: transfer });

        await waitFor(() => expect(backend.calls.add).toEqual([{ folder: 1, server: 2 }]));
        await waitFor(() => expect(within(sectionOf('Minecraft')).getByRole('link', { name: 'Beta' })).not.toBeNull());
        expect(within(sectionOf('Ungrouped')).queryByRole('link', { name: 'Beta' })).toBeNull();
    });

    test('searches the loaded page by name, address and identifier, and shows a no-results block', async () => {
        const view = mountList('servers');
        await waitForArtwork(view);
        const search = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Filter servers on this page' });

        fireEvent.change(search, { target: { value: 'Creative' } });
        expect(screen.getByRole('link', { name: 'Creative' })).not.toBeNull();
        expect(screen.queryByRole('link', { name: 'Survival' })).toBeNull();
        expect(screen.getByText('1 of 3 servers · 0 running')).not.toBeNull();
        expect(within(sectionOf('Ungrouped')).getByText('1 server')).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Clear filter' }));
        expect(screen.getByRole('link', { name: 'Survival' })).not.toBeNull();
        expect(screen.getByText('3 servers · 1 running')).not.toBeNull();

        fireEvent.change(search, { target: { value: '203.0.113.10:25566' } });
        expect(screen.getByRole('link', { name: 'Survival' })).not.toBeNull();
        expect(screen.queryByRole('link', { name: 'Creative' })).toBeNull();

        fireEvent.change(search, { target: { value: 'zzz' } });
        expect(screen.getByText('Nothing matches “zzz”')).not.toBeNull();
        expect(screen.getByText('Try a server name, identifier, address or port.')).not.toBeNull();
        expect(screen.queryByRole('link', { name: 'Survival' })).toBeNull();
        const clearButtons = screen.getAllByRole('button', { name: 'Clear filter' });
        const clearAll = clearButtons.at(-1);
        if (clearAll === undefined) throw new Error('No clear-search action');
        fireEvent.click(clearAll);
        expect(screen.getByRole('link', { name: 'Survival' })).not.toBeNull();

        fireEvent.change(search, { target: { value: 'Lobby' } });
        fireEvent.keyDown(search, { key: 'Escape' });
        expect(search.value).toBe('');
        expect(screen.getByRole('link', { name: 'Creative' })).not.toBeNull();
    });

    test('uses the engine pagination actions, and clears the search when the page changes', () => {
        const actions = { setPage: vi.fn(), setScope: vi.fn() };
        mountList('servers', {
            model: modelOf([cardItem('Alpha', 1)], {
                totals: { servers: 120, runningOnPage: 1, offlineOnPage: 0 },
                pagination: { total: 120, count: 1, perPage: 50, currentPage: 2, totalPages: 3 },
                actions,
            }),
        });

        expect(screen.getByText('120 servers · 1 running on this page')).not.toBeNull();
        expect(screen.getByText('Page 2 of 3')).not.toBeNull();
        expect(within(sectionOf('Ungrouped')).getByText('1 server on this page')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
        expect(actions.setPage).toHaveBeenCalledWith(3);
        fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
        expect(actions.setPage).toHaveBeenCalledWith(1);

        const search = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Filter servers on this page' });
        fireEvent.change(search, { target: { value: 'Alpha' } });
        expect(screen.getByText('1 of 1 on this page · 1 running')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
        expect(search.value).toBe('');
        expect(actions.setScope).not.toHaveBeenCalled();
    });

    test('offers no Mine/Others scope switch and never calls the scope action', () => {
        const actions = { setPage: vi.fn(), setScope: vi.fn() };
        mountList('servers', {
            model: modelOf([cardItem('Alpha', 1)], { canViewOthers: true, actions }),
        });

        expect(screen.queryByRole('group', { name: 'Servers shown' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Mine' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Others' })).toBeNull();
        expect(actions.setScope).not.toHaveBeenCalled();
    });

    test('explains that the search only covers the loaded page when pagination is active', () => {
        mountList('servers', {
            model: modelOf([cardItem('Alpha', 1)], {
                pagination: { total: 120, count: 1, perPage: 50, currentPage: 1, totalPages: 3 },
                totals: { servers: 120, runningOnPage: 1, offlineOnPage: 0 },
            }),
        });

        fireEvent.change(screen.getByRole('searchbox', { name: 'Filter servers on this page' }), {
            target: { value: 'zzz' },
        });
        expect(screen.getByText('Nothing matches “zzz”')).not.toBeNull();
        expect(
            screen.getByText(
                'The filter covers the servers on this page. Try a name, identifier, address or port, or check the other pages.'
            )
        ).not.toBeNull();
    });

    test('shows a tasteful empty state and keeps the before and after slots', async () => {
        backend.servers = [];
        mountList('empty', {
            slots: {
                'dashboard.before': () => <span>before-slot</span>,
                'dashboard.after': () => <span>after-slot</span>,
            },
        });

        expect(screen.getByText('before-slot')).not.toBeNull();
        expect(await screen.findByText('No servers yet')).not.toBeNull();
        expect(screen.getByText('Servers you own or are invited to will appear here.')).not.toBeNull();
        expect(screen.getByText('after-slot')).not.toBeNull();
        expect(screen.queryByRole('link', { name: 'New server' })).toBeNull();
        expect(screen.getByRole('button', { name: 'New folder' })).not.toBeNull();
    });

    test('offers the real server-create destination when the model allows creating servers', () => {
        mountList('empty', { model: modelOf([], { canCreateServers: true }) });

        expect(screen.getByRole('link', { name: 'New server' }).getAttribute('href')).toBe('/panel/servers/new');
        expect(screen.getByText('No servers yet')).not.toBeNull();
    });

    test('shows a busy skeleton grid while the model is loading', () => {
        const view = mountList('loading');

        expect(screen.getByRole('status', { name: 'Loading servers…' })).not.toBeNull();
        expect(screen.getByRole('status', { name: 'Loading servers…' }).getAttribute('aria-busy')).toBe('true');
        expect(view.container.querySelectorAll('[data-plasma-server-card="card"]')).toHaveLength(0);
        expect(screen.queryByText('No servers yet')).toBeNull();
        expect(screen.getAllByText('Loading servers…').length).toBeGreaterThan(0);
    });

    test('keeps the cards usable when folders fail, explains it and retries', async () => {
        backend.fail.folders = true;
        backend.folders = [
            fakeFolder(1, 'Minecraft', { servers: [{ id: 1, uuid: SURVIVAL_UUID, name: 'Survival', sort_order: 0 }] }),
        ];
        const view = mountList('servers');

        expect(await screen.findByText('Folders could not be loaded')).not.toBeNull();
        expect(screen.getByText(/Folders unavailable/)).not.toBeNull();
        expect(view.container.querySelectorAll('[data-plasma-server-card="card"]')).toHaveLength(3);
        expect(screen.getByRole('heading', { level: 2, name: 'Ungrouped' })).not.toBeNull();

        backend.fail.folders = false;
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByRole('heading', { level: 2, name: 'Minecraft' })).not.toBeNull();
        await waitFor(() => expect(screen.queryByText('Folders could not be loaded')).toBeNull());
    });

    test('keeps the cards usable when the egg artwork read fails, explains it and retries', async () => {
        backend.fail.images = true;
        const view = mountList('servers');

        expect(await screen.findByText('Server artwork could not be loaded')).not.toBeNull();
        expect(screen.getByText(/Artwork unavailable/)).not.toBeNull();
        expect(view.container.querySelectorAll('[data-plasma-server-card="card"]')).toHaveLength(3);
        expect(view.container.querySelector('img')).toBeNull();

        backend.fail.images = false;
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        await waitForArtwork(view);
        await waitFor(() => expect(screen.queryByText('Server artwork could not be loaded')).toBeNull());
    });

    test('a failed egg-included page read is also supplementary and retryable', async () => {
        backend.fail.servers = true;
        const view = mountList('servers');

        expect(await screen.findByText('Server artwork could not be loaded')).not.toBeNull();
        expect(screen.getByText(/Server page unavailable/)).not.toBeNull();
        expect(view.container.querySelectorAll('[data-plasma-server-card="card"]')).toHaveLength(3);

        backend.fail.servers = false;
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        await waitForArtwork(view);
    });

    test('fills the quick actions only from configuration and the create permission', async () => {
        setProviderConfig({
            support_link: 'https://support.example.test/help',
            show_email_navbar: true,
            billing_enabled: true,
            billing_url: 'https://billing.example.test/',
            discord_invite_link: 'https://discord.gg/plasma',
            show_discord_navbar: true,
        });
        const view = mountList('servers');
        await waitForArtwork(view);

        const support = screen.getByRole('link', { name: /Contact Support/ });
        expect(support.getAttribute('href')).toBe('https://support.example.test/help');
        expect(support.getAttribute('target')).toBe('_blank');
        expect(support.getAttribute('rel')).toBe('noopener noreferrer');
        expect(screen.getByRole('link', { name: /Billing Area/ }).getAttribute('href')).toBe(
            'https://billing.example.test'
        );
        expect(screen.getByRole('link', { name: /Deploy Server/ }).getAttribute('href')).toBe('/panel/servers/new');
        const community = screen.getByRole('link', { name: /Community/ });
        expect(community.getAttribute('href')).toBe('https://discord.gg/plasma');
        expect(community.getAttribute('target')).toBe('_blank');
        expect(view.container.textContent).not.toContain('19,600');
        expect(view.container.textContent).not.toContain('Security Notice');
    });

    test('uses an email support link without opening a new tab and shows only the real quick actions', async () => {
        setProviderConfig({
            support_link: 'mailto:help@example.test',
            show_email_navbar: true,
            billing_enabled: true,
            billing_url: '',
            discord_invite_link: 'https://discord.gg/plasma',
            show_discord_navbar: false,
        });
        const view = mountList('servers');
        await waitForArtwork(view);

        const support = screen.getByRole('link', { name: /Contact Support/ });
        expect(support.getAttribute('href')).toBe('mailto:help@example.test');
        expect(support.hasAttribute('target')).toBe(false);
        expect(screen.getByRole('link', { name: /Deploy Server/ })).not.toBeNull();
        // Billing has no URL yet, so whoever can create servers is led to its settings; Discord was turned off.
        const billing = screen.getByRole('link', { name: /Billing Area/ });
        expect(billing.getAttribute('href')).toBe('/panel/plasma');
        expect(billing.textContent).toContain('Not set up yet');
        expect(screen.queryByRole('link', { name: /Community/ })).toBeNull();
    });

    test('renders the dashboard copy in Spanish when the Panel locale is Spanish', async () => {
        setTestLocale('es');
        const view = mountList('servers');
        await waitForArtwork(view);

        expect(screen.getByRole('heading', { level: 1, name: 'Servidores' })).not.toBeNull();
        expect(screen.getByText('3 servidores · 1 en ejecución')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Nueva carpeta' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Vista de cuadrícula' })).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Sin carpeta' })).not.toBeNull();
        expect(screen.getByText('· Servidores que no están en ninguna carpeta')).not.toBeNull();
        expect(screen.getByRole('searchbox', { name: 'Filtrar servidores de esta página' })).not.toBeNull();
    });

    test('renders the redesigned folder controls in Spanish', async () => {
        setTestLocale('es');
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
        ];
        mountList('servers');

        expect(await screen.findByRole('button', { name: 'Contraer todo' })).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: toggleName('Minecraft') }));
        expect(within(sectionOf('Minecraft')).getByText('· Oculto')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Expandir todo' })).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Acciones de la carpeta Minecraft' }));
        const menu = screen.getByRole('menu', { name: 'Acciones de la carpeta Minecraft' });
        expect(
            within(menu)
                .getAllByRole('menuitem')
                .map((item) => item.textContent)
        ).toEqual(['Nueva subcarpeta', 'Renombrar carpeta', 'Eliminar carpeta']);
    });

    test('reports a failed drag into a folder and leaves the server where it was', async () => {
        const reportError = vi.spyOn(toast, 'error').mockReturnValue('toast');
        backend.folders = [fakeFolder(1, 'Minecraft')];
        requests.sendJson.mockRejectedValueOnce(new Error('Folder is full'));
        const view = mountList();
        await screen.findByRole('heading', { level: 2, name: 'Minecraft' });
        await waitForArtwork(view);

        dragTo(rowOf(view, 'Survival'), sectionOf('Minecraft'));

        await waitFor(() => expect(reportError).toHaveBeenCalledExactlyOnceWith('Folder is full'));
        expect(within(sectionOf('Ungrouped')).getByRole('link', { name: 'Survival' })).not.toBeNull();
        expect(within(sectionOf('Minecraft')).queryByRole('link', { name: 'Survival' })).toBeNull();
    });

    test('dropping a foldered server on an Ungrouped row takes it out of its folder', async () => {
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
        ];
        const view = mountList();
        await screen.findByRole('heading', { level: 2, name: 'Minecraft' });
        await waitForArtwork(view);

        const target = rowOf(view, 'Lobby');
        fireEvent.dragStart(rowOf(view, 'Creative'), { dataTransfer: dragTransfer() });
        fireEvent.dragOver(target, { dataTransfer: dragTransfer() });
        expect(target.getAttribute('data-plasma-over')).toBe('true');
        fireEvent.drop(target, { dataTransfer: dragTransfer() });

        await waitFor(() => expect(backend.calls.remove).toEqual([{ folder: 1, server: 2 }]));
        expect(backend.calls.add).toEqual([]);
        await waitFor(() =>
            expect(within(sectionOf('Ungrouped')).getByRole('link', { name: 'Creative' })).not.toBeNull()
        );
    });

    test('dropping a foldered server on the Ungrouped section takes it out of its folder', async () => {
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
        ];
        const view = mountList();
        await screen.findByRole('heading', { level: 2, name: 'Minecraft' });
        await waitForArtwork(view);

        dragTo(rowOf(view, 'Creative'), sectionOf('Ungrouped'));

        await waitFor(() => expect(backend.calls.remove).toEqual([{ folder: 1, server: 2 }]));
    });

    test('dropping a server on a row of another folder files it there', async () => {
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
        ];
        const view = mountList();
        await screen.findByRole('heading', { level: 2, name: 'Minecraft' });
        await waitForArtwork(view);

        dragTo(rowOf(view, 'Survival'), rowOf(view, 'Creative'));

        await waitFor(() => expect(backend.calls.add).toEqual([{ folder: 1, server: 1 }]));
        expect(window.localStorage.getItem('plasma:user-1:dashboard_servers')).toBeNull();
    });

    test('dropping a server on itself or on its own group changes nothing', () => {
        const view = mountList('servers', { model: modelOf([cardItem('Alpha', 1), cardItem('Beta', 2)]) });

        dragTo(rowOf(view, 'Alpha'), rowOf(view, 'Alpha'));
        dragTo(rowOf(view, 'Alpha'), sectionOf('Ungrouped'));

        expect(rowNames(view)).toEqual(['Alpha', 'Beta']);
        expect(window.localStorage.getItem('plasma:user-1:dashboard_servers')).toBeNull();
        expect(requests.sendJson).not.toHaveBeenCalled();
        expect(requests.sendWithoutBody).not.toHaveBeenCalled();
    });

    test('ending a drag outside any target clears the drag marks, so a later drop does nothing', () => {
        const view = mountList('servers', { model: modelOf([cardItem('Alpha', 1), cardItem('Beta', 2)]) });
        const alpha = rowOf(view, 'Alpha');
        const beta = rowOf(view, 'Beta');

        const transfer = dragTransfer();
        fireEvent.dragStart(alpha, { dataTransfer: transfer });
        expect(transfer.setData).toHaveBeenCalledExactlyOnceWith('text/plain', 'server:uuid-1');
        expect(transfer.effectAllowed).toBe('move');
        fireEvent.dragOver(beta, { dataTransfer: transfer });
        expect(alpha.getAttribute('data-plasma-dragging')).toBe('true');
        expect(beta.getAttribute('data-plasma-over')).toBe('true');

        fireEvent.dragEnd(alpha, { dataTransfer: transfer });
        expect(alpha.getAttribute('data-plasma-dragging')).toBeNull();
        expect(beta.getAttribute('data-plasma-over')).toBeNull();

        fireEvent.drop(beta, { dataTransfer: transfer });
        expect(rowNames(view)).toEqual(['Alpha', 'Beta']);
    });

    test('something dragged from outside the list is never accepted as a drop', () => {
        const view = mountList('servers', { model: modelOf([cardItem('Alpha', 1), cardItem('Beta', 2)]) });
        const alpha = rowOf(view, 'Alpha');
        const group = sectionOf('Ungrouped');

        // `fireEvent` answers false when the handler called preventDefault, which is what accepts a drop.
        expect(fireEvent.dragOver(alpha, { dataTransfer: dragTransfer() })).toBe(true);
        expect(fireEvent.dragOver(group, { dataTransfer: dragTransfer() })).toBe(true);
        fireEvent.drop(group, { dataTransfer: dragTransfer() });

        expect(alpha.getAttribute('data-plasma-over')).toBeNull();
        expect(group.getAttribute('data-plasma-over')).toBeNull();
        expect(requests.sendJson).not.toHaveBeenCalled();
    });

    test('dragging is off while the list is filtered', () => {
        const view = mountList('servers', { model: modelOf([cardItem('Alpha', 1), cardItem('Alps', 2)]) });
        expect(rowOf(view, 'Alpha').draggable).toBe(true);
        filterBy('Al');

        const alpha = rowOf(view, 'Alpha');
        const alps = rowOf(view, 'Alps');
        expect(alpha.getAttribute('draggable')).toBe('false');
        const transfer = dragTransfer();
        fireEvent.dragStart(alpha, { dataTransfer: transfer });
        fireEvent.dragOver(alps, { dataTransfer: transfer });
        fireEvent.drop(alps, { dataTransfer: transfer });
        expect(fireEvent.drop(sectionOf('Ungrouped'), { dataTransfer: transfer })).toBe(true);

        expect(transfer.setData).not.toHaveBeenCalled();
        expect(alpha.getAttribute('data-plasma-dragging')).toBeNull();
        expect(rowNames(view)).toEqual(['Alpha', 'Alps']);
    });

    test('moving a server to the place it already is asks the server for nothing', async () => {
        const reportSuccess = vi.spyOn(toast, 'success').mockReturnValue('toast');
        backend.folders = [
            fakeFolder(1, 'Minecraft', {
                servers: [{ id: 2, uuid: CREATIVE_UUID, name: 'Creative', sort_order: 0 }],
            }),
        ];
        mountList();
        await screen.findByRole('heading', { level: 2, name: 'Minecraft' });

        const foldered = await openMoveDialog('Creative');
        expect(
            within(foldered)
                .getByRole('button', { name: /Minecraft/ })
                .getAttribute('aria-pressed')
        ).toBe('true');
        fireEvent.click(within(foldered).getByRole('button', { name: 'Move' }));
        await waitFor(() => expect(reportSuccess).toHaveBeenLastCalledWith('Moved Creative to Minecraft.'));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        const unfiled = await openMoveDialog('Survival');
        fireEvent.click(within(unfiled).getByRole('button', { name: 'Move' }));
        await waitFor(() => expect(reportSuccess).toHaveBeenLastCalledWith('Survival is now ungrouped.'));

        expect(backend.calls.add).toEqual([]);
        expect(backend.calls.remove).toEqual([]);
    });

    test('a failed move stays in the dialog with its reason, and Cancel closes it', async () => {
        backend.folders = [fakeFolder(1, 'Minecraft')];
        requests.sendJson.mockRejectedValueOnce(new Error('Move refused'));
        mountList();
        await screen.findByRole('heading', { level: 2, name: 'Minecraft' });

        const dialog = await openMoveDialog('Survival');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Minecraft' }));
        fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));

        expect((await within(dialog).findByRole('alert')).textContent).toBe('Move refused');
        const cancel = within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Cancel' });
        await waitFor(() => expect(cancel.disabled).toBe(false));
        fireEvent.click(cancel);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(within(sectionOf('Ungrouped')).getByRole('link', { name: 'Survival' })).not.toBeNull();
    });

    test('a failed folder deletion explains itself in the dialog and forgets the error when reopened', async () => {
        backend.folders = [fakeFolder(1, 'Minecraft')];
        requests.sendWithoutBody.mockRejectedValueOnce(new Error('Folder is locked'));
        mountList();
        await screen.findByRole('heading', { level: 2, name: 'Minecraft' });

        chooseMenuItem(openFolderMenu('Minecraft'), 'Delete folder');
        const confirm = await screen.findByRole('dialog');
        fireEvent.click(within(confirm).getByRole('button', { name: 'Delete folder' }));
        expect((await within(confirm).findByRole('alert')).textContent).toBe('Folder is locked');

        fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(sectionOf('Minecraft')).not.toBeNull();
        chooseMenuItem(openFolderMenu('Minecraft'), 'Delete folder');
        expect(within(await screen.findByRole('dialog')).queryByRole('alert')).toBeNull();
        expect(backend.calls.delete).toEqual([]);
    });

    test('Cancel in the new-folder dialog creates nothing', async () => {
        mountList();
        fireEvent.click(screen.getByRole('button', { name: 'New folder' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Discarded' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(backend.calls.create).toEqual([]);
    });

    test('only Escape clears the filter from the keyboard', () => {
        mountList();
        const search = filterBy('Lobby');
        fireEvent.keyDown(search, { key: 'Enter' });
        expect(search.value).toBe('Lobby');
        fireEvent.keyDown(search, { key: 'Escape' });
        expect(search.value).toBe('');
    });

    test('the filtered summary uses the singular for a single server', () => {
        mountList('servers', { model: modelOf([cardItem('Alpha', 1)]) });
        expect(screen.getByText('1 server · 1 running')).not.toBeNull();
        filterBy('Alpha');
        expect(screen.getByText('1 of 1 server · 1 running')).not.toBeNull();
    });

    test('draws the configured home background under its overlay, and none by default', () => {
        const plain = mountList();
        const plainRoot = dashboardRoot(plain);
        expect(plainRoot.hasAttribute('data-plasma-home-bg')).toBe(false);
        expect(plainRoot.style.backgroundImage).toBe('');
        plain.unmount();

        Reflect.set(window, 'SiteConfiguration', {
            theme: { settings: { home_background_image: '/files/home.png', home_overlay_darkness: 40 } },
        });
        const root = dashboardRoot(mountList());
        expect(root.hasAttribute('data-plasma-home-bg')).toBe(true);
        expect(root.style.backgroundImage).toContain('0.4');
        expect(root.style.backgroundImage).toContain('/files/home.png');
    });

    test('remembers the list view on a real page but always previews the grid in the Theme Editor', async () => {
        window.localStorage.setItem('plasma_dashboard_view', 'list');
        const page = mountList();
        expect(dashboardRoot(page).getAttribute('data-plasma-view')).toBe('list');
        page.unmount();

        const { default: ServerList } = await import('./ServerList');
        rendered = renderWithTheme(
            <PanelHostContext value={previewHost()}>
                <ServerList model={modelOf([])} Default={() => null} />
            </PanelHostContext>,
            { themes }
        );
        expect(dashboardRoot(rendered).getAttribute('data-plasma-view')).toBe('grid');
    });
});
