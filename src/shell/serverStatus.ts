import type { ServerArea, ServerConflict, ServerRunState } from '@pterodactyl/sdk/theme';
import type { Translate } from '../i18n';

export type SidebarStatusTone = 'success' | 'warning' | 'danger' | 'neutral';

export interface SidebarStatus {
    readonly label: string;
    readonly tone: SidebarStatusTone;
}

const STATE_KEYS: Record<ServerRunState, string> = {
    offline: 'server_state_offline',
    starting: 'server_state_starting',
    running: 'server_state_running',
    stopping: 'server_state_stopping',
};

const CONFLICT_KEYS: Record<ServerConflict, string> = {
    installing: 'server_state_installing',
    suspended: 'server_state_suspended',
    maintenance: 'server_state_maintenance',
    transferring: 'server_state_transferring',
    'restoring-backup': 'server_state_restoring',
};

const STATE_TONES: Record<ServerRunState, SidebarStatusTone> = {
    offline: 'danger',
    starting: 'warning',
    running: 'success',
    stopping: 'warning',
};

/** The words and tone of the server sidebar's status line; always a word, never colour alone. */
export function serverSidebarStatus(area: ServerArea, t: Translate): SidebarStatus {
    if (area.conflict !== null) {
        return {
            label: t(CONFLICT_KEYS[area.conflict]),
            tone: area.conflict === 'suspended' ? 'danger' : 'warning',
        };
    }
    if (area.state === null) {
        return { label: t('server_state_unknown'), tone: 'neutral' };
    }

    return { label: t(STATE_KEYS[area.state]), tone: STATE_TONES[area.state] };
}

/** Text colour of the status word (the dark pair uses the `-text` primary only where the design does). */
export const STATUS_TEXT_CLASS: Record<SidebarStatusTone, string> = {
    success: 'text-light-success dark:text-dark-success',
    warning: 'text-light-warning dark:text-dark-warning',
    danger: 'text-light-error dark:text-dark-error',
    neutral: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
};
