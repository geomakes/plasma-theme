import { describe, expect, test } from 'vitest';
import { formatDateTime } from './format';

describe('formatDateTime', () => {
    test('formats a real timestamp in the visitor locale', () => {
        const english = formatDateTime('2026-10-11T18:24:00Z', 'en');
        expect(english).toContain('2026');
        expect(english).toMatch(/Oct/);

        const spanish = formatDateTime('2026-10-11T18:24:00Z', 'es');
        expect(spanish).toContain('2026');
        expect(spanish).toMatch(/oct/i);
    });

    test('keeps the English format when the locale is empty', () => {
        expect(formatDateTime('2026-10-11T18:24:00Z', '')).toBe(formatDateTime('2026-10-11T18:24:00Z', 'en'));
    });

    test('returns an unparseable value as delivered instead of Invalid Date', () => {
        expect(formatDateTime('not-a-date', 'en')).toBe('not-a-date');
    });
});
