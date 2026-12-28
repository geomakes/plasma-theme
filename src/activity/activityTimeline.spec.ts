import { describe, expect, test } from 'vitest';
import type { ActivityEntry } from '@pterodactyl/sdk/theme';
import { formatActivityFull, formatActivityTime, groupActivityByDay } from './activityTimeline';

const entry = (id: string, timestamp: string): ActivityEntry => ({
    id,
    event: 'server:power.start',
    actor: null,
    properties: {},
    hasMetadata: false,
    ip: null,
    timestamp,
    api: false,
    sftp: false,
    userAgent: null,
    filter: { to: '/account/activity' },
});

// Timestamps without a zone are local time, so the days are the same on every machine.
describe('groupActivityByDay', () => {
    const summary = (entries: readonly ActivityEntry[], locale: string) =>
        groupActivityByDay(entries, locale).map(({ key, label, entries: rows }) => [
            key,
            label,
            rows.map(({ id }) => id).join(),
        ]);

    test('keeps the order and splits at local midnight', () => {
        const entries = [
            entry('a', '2026-10-02T00:00:00'),
            entry('b', '2026-10-01T23:59:59'),
            entry('c', '2026-10-01T00:00:00'),
        ];
        expect(summary(entries, 'en')).toEqual([
            ['2026-10-02', 'Oct 2, 2026', 'a'],
            ['2026-10-01', 'Oct 1, 2026', 'b,c'],
        ]);
    });

    test('pads the key and writes the day in the given locale, or in English without one', () => {
        const entries = [entry('a', '2026-03-05T10:00:00')];
        expect(summary(entries, 'es')).toEqual([['2026-03-05', '5 mar 2026', 'a']]);
        expect(summary(entries, '')).toEqual([['2026-03-05', 'Mar 5, 2026', 'a']]);
    });

    test('gives every entry with an unreadable date its own group', () => {
        expect(summary([entry('a', 'unknown'), entry('b', 'unknown')], 'en')).toEqual([
            ['invalid-a', 'unknown', 'a'],
            ['invalid-b', 'unknown', 'b'],
        ]);
    });

    test('has no groups without entries', () => {
        expect(groupActivityByDay([], 'en')).toEqual([]);
    });
});

describe('activity times', () => {
    const LOCAL = '2026-10-11T15:19:00';
    const plain = (text: string) => text.replace(/\s/g, ' ');

    test('writes the time of day in the given locale', () => {
        expect(plain(formatActivityTime(LOCAL, 'en'))).toBe('3:19 PM');
        expect(formatActivityTime(LOCAL, 'es')).toBe('15:19');
    });

    test('writes the full date for the hover title', () => {
        expect(plain(formatActivityFull(LOCAL, ''))).toBe('Oct 11, 2026, 3:19 PM');
        expect(formatActivityFull(LOCAL, 'es')).toBe('11 oct 2026, 15:19');
    });

    test('returns an unreadable timestamp as it came', () => {
        expect(formatActivityTime('unknown', 'en')).toBe('unknown');
        expect(formatActivityFull('unknown', 'en')).toBe('unknown');
    });
});
