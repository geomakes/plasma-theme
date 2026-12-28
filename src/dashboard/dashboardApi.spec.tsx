import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, queryClient } from '@pterodactyl/sdk';
import { createTestServer, renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import {
    addServerToFolder,
    createFolder,
    deleteFolder,
    fetchPageEggServers,
    getFolders,
    removeServerFromFolder,
    updateFolder,
    useServerEggArtwork,
} from './dashboardApi';

const API = '/api/client/extensions/plasma-theme';
const FOLDER = {
    id: 5,
    parent_id: null,
    name: 'SMP',
    slug: null,
    color: '#bd93f9',
    sort_order: 0,
    children: [],
    servers: [],
    server_count: 0,
};

const request = vi.spyOn(http, 'request');
let rendered: RenderedView | undefined;

beforeEach(() => {
    queryClient.clear();
    request.mockReset().mockRejectedValue(new Error('Unexpected request'));
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    queryClient.clear();
});

function serverWithEgg(uuid: string, eggUuid: string | null) {
    const base = createTestServer({ uuid });

    return {
        ...base,
        attributes: {
            ...base.attributes,
            relationships: eggUuid === null ? {} : { egg: { object: 'egg', attributes: { uuid: eggUuid } } },
        },
    };
}

function serverPage(...servers: unknown[]) {
    const pagination = { total: servers.length, count: servers.length, per_page: 100, current_page: 1, total_pages: 1 };

    return { data: servers, meta: { pagination } };
}

describe('folder requests', () => {
    test.each([
        [
            'create',
            () => createFolder({ name: 'SMP', slug: null, color: '#bd93f9', parent_id: 2 }),
            {
                method: 'post',
                url: `${API}/folders`,
                data: { name: 'SMP', slug: null, color: '#bd93f9', parent_id: 2 },
            },
        ],
        [
            'update',
            () => updateFolder(5, { name: 'SMP' }),
            { method: 'put', url: `${API}/folders/5`, data: { name: 'SMP' } },
        ],
    ])('%s sends the folder and returns the stored one', async (_name, send, expected) => {
        request.mockResolvedValueOnce({ data: { data: FOLDER } });

        await expect(send()).resolves.toMatchObject({ id: 5, name: 'SMP' });
        expect(request).toHaveBeenCalledExactlyOnceWith(expected);
    });

    test.each([
        ['delete a folder', () => deleteFolder(5), { method: 'delete', url: `${API}/folders/5`, data: undefined }],
        [
            'file a server',
            () => addServerToFolder(5, 9),
            { method: 'post', url: `${API}/folders/5/servers`, data: { server_id: 9 } },
        ],
        [
            'take a server out',
            () => removeServerFromFolder(5, 9),
            { method: 'delete', url: `${API}/folders/5/servers/9`, data: undefined },
        ],
    ])('%s', async (_name, send, expected) => {
        request.mockResolvedValueOnce({ data: { success: true } });

        await send();
        expect(request).toHaveBeenCalledExactlyOnceWith(expected);
    });

    test('reads the folder tree and the ids of the filed servers', async () => {
        request.mockResolvedValueOnce({ data: { data: [FOLDER], server_ids_in_folders: [3, 4] } });

        await expect(getFolders()).resolves.toMatchObject({ data: [{ id: 5 }], serverIdsInFolders: [3, 4] });
    });
});

describe('fetchPageEggServers', () => {
    test('asks for the same page with its eggs and indexes the servers by uuid', async () => {
        request.mockResolvedValueOnce({ data: serverPage(serverWithEgg('u-1', 'egg-1')) });

        const servers = await fetchPageEggServers(3);

        expect(request).toHaveBeenCalledExactlyOnceWith({
            method: 'get',
            url: '/api/client',
            data: undefined,
            params: { page: 3, include: 'egg' },
        });
        expect([...servers.keys()]).toEqual(['u-1']);
    });

    test('refuses a payload that is not a server', async () => {
        request.mockResolvedValueOnce({ data: serverPage({ attributes: { uuid: 'u-1' } }) });

        await expect(fetchPageEggServers(1)).rejects.toThrow('Unexpected response from /api/client.');
    });
});

describe('useServerEggArtwork', () => {
    function Artwork({ uuid, enabled }: { readonly uuid: string; readonly enabled?: boolean }) {
        return <output>{useServerEggArtwork(uuid, enabled) ?? 'none'}</output>;
    }

    function answer(servers: unknown[]): void {
        request.mockImplementation(async ({ url }) => ({
            data: url === '/api/client' ? serverPage(...servers) : { data: { 'egg-1': '/art/egg-1.png' } },
        }));
    }

    async function settled(): Promise<string | null> {
        await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(queryClient.isFetching()).toBe(0));

        return screen.getByRole('status').textContent;
    }

    test('finds the artwork of the egg this server uses', async () => {
        answer([serverWithEgg('other', 'egg-2'), serverWithEgg('mine', 'egg-1')]);
        rendered = renderWithTheme(<Artwork uuid='mine' />);

        await waitFor(() => expect(screen.getByRole('status').textContent).toBe('/art/egg-1.png'));
        expect(request).toHaveBeenCalledWith({
            method: 'get',
            url: '/api/client',
            data: undefined,
            params: { include: 'egg', per_page: 100 },
        });
    });

    test.each([
        ['the server is not listed', [serverWithEgg('other', 'egg-1')]],
        ['its egg was not included', [serverWithEgg('mine', null)]],
        ['its egg has no artwork', [serverWithEgg('mine', 'egg-2')]],
    ])('has none when %s', async (_case, servers) => {
        answer(servers);
        rendered = renderWithTheme(<Artwork uuid='mine' />);

        expect(await settled()).toBe('none');
    });

    test('asks for nothing while the page draws no artwork', () => {
        rendered = renderWithTheme(<Artwork uuid='mine' enabled={false} />);

        expect(screen.getByRole('status').textContent).toBe('none');
        expect(request).not.toHaveBeenCalled();
    });
});
