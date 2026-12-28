import { describe, expect, test } from 'vitest';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import { createTestServer } from '@pterodactyl/sdk/testing';
import { canUseFiles, canUseSettings, hasServerPermission } from './serverAccess';

const subuser = (...permissions: string[]): Server => createTestServer({ owner: false, permissions });

function withoutMeta(owner: boolean): Server {
    const { meta: _meta, ...server } = createTestServer({ owner });

    return server as Server;
}

describe('server access', () => {
    test('an owner may use everything, with or without the visitor meta', () => {
        for (const server of [createTestServer({ owner: true, permissions: [] }), withoutMeta(true)]) {
            expect(canUseFiles(server)).toBe(true);
            expect(canUseSettings(server)).toBe(true);
        }
    });

    test('the visitor meta alone is enough to recognise the owner', () => {
        const server = createTestServer({ owner: false, permissions: [] });
        const owner = { ...server, meta: { ...server.meta, is_server_owner: true } } as Server;

        expect(canUseFiles(server)).toBe(false);
        expect(canUseFiles(owner)).toBe(true);
    });

    test('a visitor whose grants were not delivered may use nothing', () => {
        expect(canUseFiles(withoutMeta(false))).toBe(false);
        expect(canUseSettings(withoutMeta(false))).toBe(false);
    });

    test('Files needs any file grant and Settings needs a settings grant or SFTP', () => {
        expect(canUseFiles(subuser('file.read'))).toBe(true);
        expect(canUseFiles(subuser('files.read', 'control.console'))).toBe(false);
        expect(canUseSettings(subuser('file.read'))).toBe(false);
        expect(canUseSettings(subuser('file.sftp'))).toBe(true);
        expect(canUseSettings(subuser('settings.rename'))).toBe(true);
    });

    test('an exact permission needs that exact grant or the wildcard', () => {
        expect(hasServerPermission(subuser('file.read'), 'file.read')).toBe(true);
        expect(hasServerPermission(subuser('file.read-content'), 'file.read')).toBe(false);
        expect(hasServerPermission(subuser('*'), 'backup.create')).toBe(true);
    });
});
