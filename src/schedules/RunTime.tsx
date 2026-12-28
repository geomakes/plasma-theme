import { useT } from '../i18n';
import { fullDateTime, relativeTime } from '../backups/backupTime';

/**
 * A schedule's last or next run: the localized relative phrase in the mono type the Stitch rows
 * use, with the full date on hover and the exact time in `dateTime`. When the engine has no run
 * time (a new or disabled schedule) it shows the caller's empty text.
 */
export function ScheduleRunTime({ at, empty }: { readonly at: string | null; readonly empty: string }) {
    const { locale } = useT('schedules');

    if (at === null) {
        return (
            <span className='font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {empty}
            </span>
        );
    }

    const relative = relativeTime(at, locale);
    const full = fullDateTime(at, locale);

    return (
        <time
            dateTime={at}
            title={full}
            className='font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface'
        >
            {relative ?? full}
        </time>
    );
}
