import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiContractError } from '../core/api/request';
import { fetchEggCatalog, importCatalogEgg, refreshEggCatalog } from './editorApi';

/*
 * The four Panel-core egg catalogue calls, measured against Panel v2.0.0:
 *   GET  /api/admin/eggs/catalog                     -> { data: [{ id, name, description, category, source_url }] }
 *   POST /api/admin/eggs/catalog/refresh             -> 204
 *   POST /api/admin/eggs/catalog/import {catalog_id} -> 201 { object: 'egg', attributes: { id, name, ... } }
 *   GET  /api/admin/eggs?per_page=1                  -> { object: 'list', data: [{ attributes }], meta: { pagination: { total } } }
 *
 * `http` is the Panel's axios instance (the same one request.ts uses for CSRF and session cookies).
 */

const httpMock = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@pterodactyl/sdk', () => ({
    http: httpMock,
    httpErrorToHuman: (cause: unknown) => (cause instanceof Error ? cause.message : 'An unexpected error occurred.'),
}));

const CATALOG_ENTRY = {
    id: 'games-paper',
    name: 'Paper',
    description: 'High performance Minecraft server.',
    category: 'games',
    source_url: 'https://eggs.pterodactyl.io/egg/games-paper',
};

interface RequestCall {
    readonly method?: string;
    readonly url?: string;
    readonly data?: unknown;
    readonly params?: unknown;
    readonly signal?: AbortSignal;
}

function callAt(index: number): RequestCall {
    return (httpMock.request.mock.calls[index]?.[0] ?? {}) as RequestCall;
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('the egg catalogue API', () => {
    test('GETs the official catalogue and validates every entry', async () => {
        httpMock.request.mockResolvedValueOnce({ data: { data: [CATALOG_ENTRY] } });
        const controller = new AbortController();

        const entries = await fetchEggCatalog(controller.signal);

        expect(entries).toEqual([CATALOG_ENTRY]);
        const call = callAt(0);
        expect(call.method).toBe('get');
        expect(call.url).toBe('/api/admin/eggs/catalog');
        expect(call.signal).toBe(controller.signal);
    });

    test('rejects a catalogue body that does not match the contract', async () => {
        httpMock.request.mockResolvedValueOnce({ data: { data: [{ id: 'games-paper', name: 'Paper' }] } });

        await expect(fetchEggCatalog()).rejects.toBeInstanceOf(ApiContractError);
    });

    test('POSTs the refresh route without a body', async () => {
        httpMock.request.mockResolvedValueOnce({ data: '' });

        await refreshEggCatalog();

        const call = callAt(0);
        expect(call.method).toBe('post');
        expect(call.url).toBe('/api/admin/eggs/catalog/refresh');
        expect(call.data).toBeUndefined();
    });

    test('imports one catalogue egg by catalog_id and reads the created resource', async () => {
        httpMock.request.mockResolvedValueOnce({
            data: {
                object: 'egg',
                attributes: { id: 42, name: 'Paper', author: 'support@pterodactyl.io', relationships: [] },
                meta: { resource: 'http://localhost:8088/api/admin/eggs/42' },
            },
        });

        const imported = await importCatalogEgg('games-paper');

        expect(imported).toEqual({ id: 42, name: 'Paper' });
        const call = callAt(0);
        expect(call.method).toBe('post');
        expect(call.url).toBe('/api/admin/eggs/catalog/import');
        expect(call.data).toEqual({ catalog_id: 'games-paper' });
    });

    test('rejects an import response without the created egg identity', async () => {
        httpMock.request.mockResolvedValueOnce({ data: { object: 'egg', attributes: { name: 'Paper' } } });

        await expect(importCatalogEgg('games-paper')).rejects.toBeInstanceOf(ApiContractError);
    });
});
