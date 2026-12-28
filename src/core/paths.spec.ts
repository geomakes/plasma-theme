import { describe, expect, test } from 'vitest';
import { stripTrailingSlashes } from './paths';

describe('stripTrailingSlashes', () => {
    test.each([
        ['', ''],
        ['/', ''],
        ['///', ''],
        ['/server/a1b2', '/server/a1b2'],
        ['/server/a1b2/', '/server/a1b2'],
        ['/server/a1b2///', '/server/a1b2'],
        ['/a//b/', '/a//b'],
        ['relative/path/', 'relative/path'],
    ])('%j → %j', (input, expected) => {
        expect(stripTrailingSlashes(input)).toBe(expected);
    });

    test('is linear on long slash runs (no regex backtracking stall)', () => {
        const slashes = '/'.repeat(200_000);

        const started = performance.now();
        expect(stripTrailingSlashes(slashes)).toBe('');
        // The run that makes `/\/+$/` quadratic is one that does not end the path: it takes many seconds there.
        expect(stripTrailingSlashes(`${slashes}x`)).toBe(`${slashes}x`);

        // Far above what a linear scan needs on a busy machine, far below the quadratic one.
        expect(performance.now() - started).toBeLessThan(2000);
    });
});
