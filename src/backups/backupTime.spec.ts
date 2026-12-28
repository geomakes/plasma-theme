import { describe, expect, test } from 'vitest';
import { fullDateTime, relativeTime } from './backupTime';

const NOW = Date.parse('2026-10-12T12:00:00Z');
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const relativeTo = (offset: number, locale = 'en') => relativeTime(new Date(NOW + offset).toISOString(), locale, NOW);

describe('relativeTime', () => {
    test.each([
        ['under a minute', -59 * SECOND, 'now'],
        ['exactly one minute', -60 * SECOND, '1 minute ago'],
        ['the last full minute count', -59 * MINUTE, '59 minutes ago'],
        ['exactly one hour', -HOUR, '1 hour ago'],
        ['under a day', -23 * HOUR, '23 hours ago'],
        ['exactly one day', -DAY, 'yesterday'],
        ['under a week', -6 * DAY, '6 days ago'],
        ['exactly one week', -7 * DAY, 'last week'],
        ['under a month', -28 * DAY, '4 weeks ago'],
        ['over a month', -31 * DAY, 'last month'],
        ['under a year', -300 * DAY, '10 months ago'],
        ['over a year', -366 * DAY, 'last year'],
        ['several years', -1096 * DAY, '3 years ago'],
    ])('names a past time of %s', (_case, offset, expected) => {
        expect(relativeTo(offset)).toBe(expected);
    });

    test.each([
        [5 * MINUTE, 'in 5 minutes'],
        [3 * HOUR, 'in 3 hours'],
        [DAY, 'tomorrow'],
        [14 * DAY, 'in 2 weeks'],
    ])('names a coming time (%d ms ahead)', (offset, expected) => {
        expect(relativeTo(offset)).toBe(expected);
    });

    test('speaks the given locale and falls back to English without one', () => {
        expect(relativeTo(-3 * DAY, 'es')).toBe('hace 3 días');
        expect(relativeTo(-3 * DAY, '')).toBe('3 days ago');
    });

    test('has no phrase for an unreadable timestamp', () => {
        expect(relativeTime('not a date', 'en', NOW)).toBeNull();
    });
});

describe('fullDateTime', () => {
    // Without a zone the timestamp is local time, so the text is the same on every machine.
    const LOCAL = '2026-10-11T15:19:00';

    test('writes the date and the time in the given locale', () => {
        expect(fullDateTime(LOCAL, 'en').replace(/\s/g, ' ')).toBe('Oct 11, 2026, 3:19 PM');
        expect(fullDateTime(LOCAL, 'es')).toBe('11 oct 2026, 15:19');
    });

    test('falls back to English without a locale', () => {
        expect(fullDateTime(LOCAL, '')).toBe(fullDateTime(LOCAL, 'en'));
    });

    test('returns an unreadable timestamp as it came', () => {
        expect(fullDateTime('not a date', 'en')).toBe('not a date');
    });
});
