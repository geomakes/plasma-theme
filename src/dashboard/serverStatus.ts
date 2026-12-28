import type { ServerCardState, ServerUnavailableReason, ServerRunState } from '@pterodactyl/sdk/theme';

/*
 * The dashboard card's status vocabulary: the power state or unavailability reason the model
 * reports, mapped to one translation key and one visual tone. State is always a word plus its
 * colour, never the colour alone.
 */

export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral';

export type CardStatusKey =
    | 'status_checking'
    | 'status_offline'
    | 'status_starting'
    | 'status_running'
    | 'status_stopping'
    | 'status_installing'
    | 'status_suspended'
    | 'status_maintenance'
    | 'status_transferring'
    | 'status_restoring'
    | 'status_connection_error'
    | 'status_unavailable';

export interface CardStatus {
    readonly key: CardStatusKey;
    readonly tone: StatusTone;
}

const RUN_STATE: Record<ServerRunState, CardStatus> = {
    offline: { key: 'status_offline', tone: 'neutral' },
    starting: { key: 'status_starting', tone: 'warning' },
    running: { key: 'status_running', tone: 'success' },
    stopping: { key: 'status_stopping', tone: 'warning' },
};

const UNAVAILABLE_STATE: Record<ServerUnavailableReason, CardStatus> = {
    installing: { key: 'status_installing', tone: 'warning' },
    suspended: { key: 'status_suspended', tone: 'danger' },
    maintenance: { key: 'status_maintenance', tone: 'warning' },
    transferring: { key: 'status_transferring', tone: 'warning' },
    'restoring-backup': { key: 'status_restoring', tone: 'warning' },
    'connection-error': { key: 'status_connection_error', tone: 'danger' },
    unavailable: { key: 'status_unavailable', tone: 'danger' },
};

export function cardStatus(state: ServerCardState): CardStatus {
    if (state.kind === 'ready') return RUN_STATE[state.power];
    if (state.kind === 'unavailable') return UNAVAILABLE_STATE[state.reason];

    return { key: 'status_checking', tone: 'neutral' };
}
