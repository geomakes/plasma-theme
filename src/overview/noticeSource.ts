import type { SdkServer as Server } from '@pterodactyl/sdk';

/**
 * What the server notices need: the server uuid (announcements are scoped to it) and the API
 * server (the RAM alert reads the owner and the billing service). `ServerLayoutModel` and the
 * page models satisfy it structurally, so the same components work as frame sections on the
 * server pages and inline (after the stats row) on the console and the server dashboard.
 */
export interface ServerNoticeSource {
    readonly uuid: string;
    readonly server: Server;
}
