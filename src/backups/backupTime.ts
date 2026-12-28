/**
 * Locale-aware time formatting for the backup cards and the activity log. `Intl` takes the locale
 * `useT` reports (the Panel's active language), so "18 days ago" reads correctly in Spanish too.
 */
export function relativeTime(timestamp: string, locale: string, now: number = Date.now()): string | null {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return null;

    const seconds = Math.round((date.getTime() - now) / 1000);
    const magnitude = Math.abs(seconds);
    const format = new Intl.RelativeTimeFormat(locale === '' ? 'en' : locale, { numeric: 'auto' });

    if (magnitude < 60) return format.format(0, 'second');
    if (magnitude < 3600) return format.format(Math.round(seconds / 60), 'minute');
    if (magnitude < 86400) return format.format(Math.round(seconds / 3600), 'hour');
    if (magnitude < 604800) return format.format(Math.round(seconds / 86400), 'day');
    if (magnitude < 2629800) return format.format(Math.round(seconds / 604800), 'week');
    if (magnitude < 31557600) return format.format(Math.round(seconds / 2629800), 'month');

    return format.format(Math.round(seconds / 31557600), 'year');
}

/** The full date and time shown on hover for a timestamp. */
export function fullDateTime(timestamp: string, locale: string): string {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return timestamp;

    return new Intl.DateTimeFormat(locale === '' ? 'en' : locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(date);
}
