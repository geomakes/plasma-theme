import type { ScheduleTaskAction } from '@pterodactyl/sdk/theme';
import type { Translate } from '../i18n';

/** The localized label of a task action; the model option's own label is the fallback. */
export function taskActionLabel(action: ScheduleTaskAction, t: Translate, fallback?: string): string {
    if (action === 'command') return t('action_command');
    if (action === 'power') return t('action_power');
    if (action === 'backup') return t('action_backup');

    return fallback ?? action;
}

/** The localized label of a power signal payload; unknown signals keep their raw value. */
export function powerSignalLabel(signal: string, t: Translate, fallback?: string): string {
    if (signal === 'start') return t('power_start');
    if (signal === 'restart') return t('power_restart');
    if (signal === 'stop') return t('power_stop');
    if (signal === 'kill') return t('power_kill');

    return fallback ?? signal;
}
