import type { SdkServer as Server } from '@pterodactyl/sdk';

/*
 * Read-only area access for the card's menu, mirroring the Panel's route guards: Files needs any
 * `file.*` grant and Settings needs `settings.*` or `file.sftp`. The server's meta reports the
 * signed-in visitor's grants; owners (and payloads without meta) may use everything. The card
 * model only carries console/power permissions, so these two derive from the server itself.
 */

function grantsOf(server: Server): readonly string[] {
    if (server.meta?.is_server_owner === true || server.attributes.server_owner) return ['*'];

    return server.meta?.user_permissions ?? [];
}

export function hasServerPermission(server: Server, permission: string): boolean {
    const grants = grantsOf(server);
    if (grants.includes('*')) return true;
    if (permission.endsWith('.*')) {
        const prefix = permission.slice(0, -1);

        return grants.some((grant) => grant.startsWith(prefix));
    }

    return grants.includes(permission);
}

export function canUseFiles(server: Server): boolean {
    return hasServerPermission(server, 'file.*');
}

export function canUseSettings(server: Server): boolean {
    return hasServerPermission(server, 'settings.*') || hasServerPermission(server, 'file.sftp');
}
