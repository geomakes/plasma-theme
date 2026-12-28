import { describe, expect, test } from 'vitest';
import type { ServerArea } from '@pterodactyl/sdk/theme';
import { serverSidebarStatus } from './serverStatus';

const status = (area: Pick<ServerArea, 'state' | 'conflict'>) => serverSidebarStatus(area as ServerArea, (key) => key);

describe('serverSidebarStatus', () => {
    test.each([
        ['offline', 'danger'],
        ['starting', 'warning'],
        ['running', 'success'],
        ['stopping', 'warning'],
    ] as const)('a server that is %s reads as %s', (state, tone) => {
        expect(status({ state, conflict: null })).toEqual({ label: `server_state_${state}`, tone });
    });

    test.each([
        ['installing', 'installing', 'warning'],
        ['suspended', 'suspended', 'danger'],
        ['maintenance', 'maintenance', 'warning'],
        ['transferring', 'transferring', 'warning'],
        ['restoring-backup', 'restoring', 'warning'],
    ] as const)('the conflict %s wins over the power state', (conflict, key, tone) => {
        expect(status({ state: 'running', conflict })).toEqual({ label: `server_state_${key}`, tone });
    });

    test('an unknown state says so', () => {
        expect(status({ state: null, conflict: null })).toEqual({ label: 'server_state_unknown', tone: 'neutral' });
    });
});
