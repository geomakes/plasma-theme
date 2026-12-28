import { intlLocale } from '../i18n';

/**
 * A date and a time in the visitor's locale ("Oct 11, 2026, 6:24 PM" / "11 oct 2026, 18:24"),
 * used for API key, SSH key and linked account metadata. A value that is not a date is shown as
 * delivered instead of "Invalid Date".
 */
export function formatDateTime(value: string, locale: string): string {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return value;

    return new Intl.DateTimeFormat(intlLocale(locale), {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}
