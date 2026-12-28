import type { SdkServer as Server } from '@pterodactyl/sdk';
import type { ServerConflict, ServerRunState } from '@pterodactyl/sdk/theme';
import { serverConflictOf } from './serverState';
import { useServerResources } from '../core/panelHost';

export interface ServerLiveStatus {
    readonly state: ServerRunState | null;
    readonly conflict: ServerConflict | null;
    /** Milliseconds since the server started; null while it is offline, conflicted or unknown. */
    readonly uptimeMs: number | null;
    readonly loading: boolean;
}

function runStateOf(value: string | undefined): ServerRunState | null {
    if (value === 'stopped') return 'offline';
    if (value === 'offline' || value === 'starting' || value === 'running' || value === 'stopping') return value;

    return null;
}

/**
 * The page header's live status and uptime. `useServerResources` is the SDK query the server area
 * keeps current from the "stats"/"status" websocket events (and polls like the dashboard), so a
 * screen can show them without duplicating the resources view's own model.
 */
export function useServerLiveStatus(server: Server): ServerLiveStatus {
    const conflict = serverConflictOf(server);
    const query = useServerResources(server.attributes.uuid);
    const state = runStateOf(query.data?.attributes.current_state);
    const live = state === 'starting' || state === 'running' || state === 'stopping';
    const uptimeMs = conflict === null && live ? (query.data?.attributes.resources.uptime ?? null) : null;

    return { state, conflict, uptimeMs, loading: query.isPending };
}
