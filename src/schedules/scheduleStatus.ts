import type { ScheduleSummary } from '@pterodactyl/sdk/theme';

/** The translation key of a schedule's state, processing winning over active. */
export function scheduleStatusKey(
    schedule: ScheduleSummary
): 'status_processing' | 'status_active' | 'status_inactive' {
    if (schedule.processing) return 'status_processing';
    if (schedule.active) return 'status_active';

    return 'status_inactive';
}

/** The Stitch pill tone of a schedule's state. */
export function scheduleStatusClass(schedule: ScheduleSummary): string {
    if (schedule.processing) {
        return 'border-light-warning/30 bg-light-warning/15 text-light-warning dark:border-dark-warning/30 dark:bg-dark-warning/15 dark:text-dark-warning';
    }
    if (schedule.active) {
        return 'border-light-success/30 bg-light-success/15 text-light-success dark:border-dark-success/30 dark:bg-dark-success/15 dark:text-dark-success';
    }

    return 'border-light-outline bg-light-surface-container-high text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant';
}
