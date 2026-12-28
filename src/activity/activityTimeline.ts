import type { ActivityEntry } from '@pterodactyl/sdk/theme';

export interface ActivityDayGroup {
    readonly key: string;
    readonly label: string;
    readonly entries: ActivityEntry[];
}

function intlLocale(locale: string): string {
    return locale === '' ? 'en' : locale;
}

/** Groups the already-ordered entries by local calendar day for the timeline. */
export function groupActivityByDay(entries: readonly ActivityEntry[], locale: string): readonly ActivityDayGroup[] {
    const dayFormat = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium' });
    const groups: ActivityDayGroup[] = [];

    for (const entry of entries) {
        const date = new Date(entry.timestamp);
        const valid = !Number.isNaN(date.getTime());
        const key = valid
            ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
            : `invalid-${entry.id}`;
        let group = groups.find((candidate) => candidate.key === key);

        if (group === undefined) {
            group = { key, label: valid ? dayFormat.format(date) : entry.timestamp, entries: [] };
            groups.push(group);
        }

        group.entries.push(entry);
    }

    return groups;
}

/** The localized time of day, such as "3:19 PM" or "15:19". */
export function formatActivityTime(timestamp: string, locale: string): string {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return timestamp;

    return new Intl.DateTimeFormat(intlLocale(locale), { timeStyle: 'short' }).format(date);
}

/** The full localized date and time for the timestamp's hover title. */
export function formatActivityFull(timestamp: string, locale: string): string {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return timestamp;

    return new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
