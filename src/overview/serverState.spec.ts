import { describe, expect, test } from 'vitest';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import { createTestServer } from '@pterodactyl/sdk/testing';
import { isOffline, primaryAddressOf, serverConflictOf } from './serverState';

function serverWith(attributes: Record<string, unknown>): Server {
    const base = createTestServer({});

    return { ...base, attributes: { ...base.attributes, ...attributes } } as Server;
}

describe('serverConflictOf', () => {
    test.each([
        ['installing', 'installing'],
        ['install_failed', 'installing'],
        ['reinstall_failed', 'installing'],
        ['suspended', 'suspended'],
        ['restoring_backup', 'restoring-backup'],
    ])('status %s reads as %s', (status, conflict) => {
        expect(serverConflictOf(serverWith({ status }))).toBe(conflict);
    });

    test('a server without status, maintenance or transfer has no conflict', () => {
        const server = serverWith({ status: null, is_node_under_maintenance: false, is_transferring: false });

        expect(serverConflictOf(server)).toBeNull();
    });

    test('maintenance comes before a transfer, and both before a restore', () => {
        expect(serverConflictOf(serverWith({ status: null, is_node_under_maintenance: true }))).toBe('maintenance');
        expect(serverConflictOf(serverWith({ status: null, is_transferring: true }))).toBe('transferring');
        expect(serverConflictOf(serverWith({ is_node_under_maintenance: true, is_transferring: true }))).toBe(
            'maintenance'
        );
        expect(serverConflictOf(serverWith({ status: 'restoring_backup', is_transferring: true }))).toBe(
            'transferring'
        );
    });

    test('installing and suspended win over the state of the node', () => {
        const node = { is_node_under_maintenance: true, is_transferring: true };

        expect(serverConflictOf(serverWith({ status: 'installing', ...node }))).toBe('installing');
        expect(serverConflictOf(serverWith({ status: 'suspended', ...node }))).toBe('suspended');
    });
});

describe('isOffline', () => {
    test('is true for an offline or unknown state only', () => {
        expect(isOffline(null)).toBe(true);
        expect(isOffline('offline')).toBe(true);
        expect(isOffline('starting')).toBe(false);
        expect(isOffline('running')).toBe(false);
        expect(isOffline('stopping')).toBe(false);
    });
});

describe('primaryAddressOf', () => {
    const allocation = (attributes: Record<string, unknown>) => ({ object: 'allocation', attributes });
    const primary = { is_default: true, ip: '203.0.113.10', ip_alias: null, port: 25565 };
    const addressOf = (data: unknown) =>
        primaryAddressOf(serverWith({ relationships: { allocations: { object: 'list', data } } }));

    test('uses the alias when there is one, else the ip', () => {
        expect(addressOf([allocation({ ...primary, ip_alias: 'play.example.com' })])).toBe('play.example.com:25565');
        expect(addressOf([allocation(primary)])).toBe('203.0.113.10:25565');
        expect(addressOf([allocation({ ...primary, ip_alias: '' })])).toBe('203.0.113.10:25565');
    });

    test('takes the default allocation wherever it is listed', () => {
        const other = allocation({ ...primary, is_default: false, port: 25570 });

        expect(addressOf([other, allocation(primary)])).toBe('203.0.113.10:25565');
        expect(addressOf([other])).toBeNull();
    });

    test('skips malformed entries and keeps looking for a usable one', () => {
        const malformed = [
            null,
            { object: 'allocation' },
            allocation({ ...primary, ip: 42 }),
            allocation({ ...primary, port: '25565' }),
        ];

        expect(addressOf(malformed)).toBeNull();
        expect(addressOf([...malformed, allocation(primary)])).toBe('203.0.113.10:25565');
    });

    test('is null without any allocation data', () => {
        expect(addressOf([])).toBeNull();
        expect(addressOf('none')).toBeNull();
        expect(primaryAddressOf(serverWith({ relationships: {} }))).toBeNull();
        expect(primaryAddressOf(serverWith({ relationships: undefined }))).toBeNull();
    });
});
