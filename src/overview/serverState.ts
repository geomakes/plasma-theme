import type { SdkServer as Server } from '@pterodactyl/sdk';
import type { ServerConflict, ServerRunState } from '@pterodactyl/sdk/theme';
import { isRecord } from '../core/records';

/*
 * The server vocabulary shared by the dashboard, the console, the side console and the frame
 * sections.
 */

export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral';

/** The same reasons the engine uses to replace a server's pages with a conflict notice. */
export function serverConflictOf(server: Server): ServerConflict | null {
    const { status, is_node_under_maintenance: maintenance, is_transferring: transferring } = server.attributes;

    if (status === 'installing' || status === 'install_failed' || status === 'reinstall_failed') return 'installing';
    if (status === 'suspended') return 'suspended';
    if (maintenance) return 'maintenance';
    if (transferring) return 'transferring';

    return status === null ? null : 'restoring-backup';
}

export function isOffline(state: ServerRunState | null): boolean {
    return state === null || state === 'offline';
}

/** The primary allocation as "alias-or-ip:port", the address players connect to. */
export function primaryAddressOf(server: Server): string | null {
    const allocations: unknown = server.attributes.relationships?.allocations;
    if (!isRecord(allocations) || !Array.isArray(allocations.data)) return null;
    for (const entry of allocations.data) {
        if (!isRecord(entry) || !isRecord(entry.attributes)) continue;
        const { is_default: isDefault, ip, ip_alias: alias, port } = entry.attributes;
        if (isDefault !== true || typeof ip !== 'string' || typeof port !== 'number') continue;

        return `${typeof alias === 'string' && alias !== '' ? alias : ip}:${port}`;
    }

    return null;
}
