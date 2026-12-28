import { describe, expect, test } from 'vitest';
import { uptimeToString } from './format';

describe('uptimeToString', () => {
    test('shows hours, minutes and seconds below one day', () => {
        expect(uptimeToString(0)).toBe('0h 0m 0s');
        expect(uptimeToString(59_999)).toBe('0h 0m 59s');
        expect(uptimeToString(3_723_000)).toBe('1h 2m 3s');
        expect(uptimeToString(86_399_999)).toBe('23h 59m 59s');
    });

    test('shows days, hours and minutes from one day up, dropping seconds', () => {
        expect(uptimeToString(86_400_000)).toBe('1d 0h 0m');
        expect(uptimeToString(93_784_000)).toBe('1d 2h 3m');
        expect(uptimeToString(2 * 86_400_000 + 5 * 3_600_000 + 7 * 60_000 + 59_000)).toBe('2d 5h 7m');
    });

    test('clamps negative and non-finite values to zero', () => {
        expect(uptimeToString(-1)).toBe('0h 0m 0s');
        expect(uptimeToString(Number.NaN)).toBe('0h 0m 0s');
        expect(uptimeToString(Number.POSITIVE_INFINITY)).toBe('0h 0m 0s');
    });
});
