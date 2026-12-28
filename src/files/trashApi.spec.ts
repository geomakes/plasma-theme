import { beforeEach, describe, expect, test, vi } from 'vitest';
import { http } from '@pterodactyl/sdk';
import { ApiContractError } from '../core/api/request';
import { DELETE_URL, SERVER_UUID, TRASH_URL, httpFailure, trashFile } from './testSupport';
import { deleteFromTrash, listTrash, moveToTrash, restoreFromTrash } from './trashApi';

const request = vi.spyOn(http, 'request');

beforeEach(() => {
    request.mockReset();
    request.mockResolvedValue({ data: undefined });
});

describe('listTrash', () => {
    test('reads the trash folder and lists it in natural name order', async () => {
        const data = [trashFile('world10.zip'), trashFile('World2.zip', null)];
        request.mockResolvedValue({ data: { object: 'list', data } });

        const files = await listTrash(SERVER_UUID);

        expect(request).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                method: 'get',
                url: `/api/client/servers/${SERVER_UUID}/files/list`,
                params: { directory: '/plasma_trash' },
            })
        );
        expect(files).toEqual([
            { name: 'World2.zip', kind: 'file', size: 0, modifiedAt: '2026-01-02T00:00:00Z', file: data[1] },
            { name: 'world10.zip', kind: 'file', size: 2048, modifiedAt: '2026-01-02T00:00:00Z', file: data[0] },
        ]);
    });

    test('a missing folder is an empty trash; any other failure is passed on', async () => {
        request.mockRejectedValueOnce(httpFailure(404));
        await expect(listTrash(SERVER_UUID)).resolves.toEqual([]);

        const failure = httpFailure(500);
        request.mockRejectedValueOnce(failure);
        await expect(listTrash(SERVER_UUID)).rejects.toBe(failure);
    });

    test('rejects a listing with an unexpected shape', async () => {
        request.mockResolvedValue({ data: { object: 'list', data: [{ object: 'file_object', attributes: {} }] } });

        await expect(listTrash(SERVER_UUID)).rejects.toBeInstanceOf(ApiContractError);
    });
});

describe('trash changes', () => {
    test('moves, restores and deletes through their own endpoints', async () => {
        await moveToTrash(SERVER_UUID, '/config', ['a.txt']);
        await restoreFromTrash(SERVER_UUID, ['b.txt']);
        await deleteFromTrash(SERVER_UUID, ['c.txt']);

        expect(request.mock.calls.map(([call]) => call)).toEqual([
            { method: 'post', url: TRASH_URL, data: { directory: '/config', files: ['a.txt'] } },
            { method: 'post', url: `${TRASH_URL}/restore`, data: { files: ['b.txt'] } },
            { method: 'post', url: DELETE_URL, data: { root: '/plasma_trash', files: ['c.txt'] } },
        ]);
    });
});
