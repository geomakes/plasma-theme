import { describe, expect, test } from 'vitest';
import {
    ANNOUNCEMENT_ICON_CHOICES,
    ANNOUNCEMENT_ICON_NAMES,
    LINK_SHAPE,
    TARGETS_QUERY_KEY,
    TYPE_OPTIONS,
    VARIATION_OPTIONS,
    expiryText,
    fromLocalInput,
    optionText,
    targetSummary,
    toLocalInput,
} from './announcementModel';

/*
 * Pure rules of the Announcements editor: labels for stored values, the datetime-local round trip
 * and the expiry/target summaries shown on the cards. A wrong round trip would silently move an
 * expiry date — the times are computed with the local timezone the browser uses.
 */

describe('option text', () => {
    test('resolves a stored value to its Stitch label', () => {
        expect(optionText(TYPE_OPTIONS, 'warning')).toBe('Warning');
        expect(optionText(VARIATION_OPTIONS, 'split')).toBe('Border');
        expect(optionText(VARIATION_OPTIONS, 'outline')).toBe('Subtle');
    });

    test('falls back to the raw value when nothing matches', () => {
        expect(optionText(TYPE_OPTIONS, 'legacy-value')).toBe('legacy-value');
        expect(optionText([], 'x')).toBe('x');
    });

    test('offers Info, Warning, Success and Error in that order', () => {
        expect(TYPE_OPTIONS.map((option) => option.value)).toEqual(['info', 'warning', 'success', 'error']);
    });

    test('every option table pins its exact value/label pairs (the Stitch copy)', () => {
        expect(TYPE_OPTIONS.map((option) => [option.value, option.label])).toEqual([
            ['info', 'Info'],
            ['warning', 'Warning'],
            ['success', 'Success'],
            ['error', 'Error'],
        ]);
        expect(VARIATION_OPTIONS.map((option) => [option.value, option.label])).toEqual([
            ['split', 'Border'],
            ['solid', 'Solid'],
            ['outline', 'Subtle'],
        ]);
    });

    test('every option value resolves back to its own label', () => {
        for (const [options] of [[TYPE_OPTIONS], [VARIATION_OPTIONS]] as const) {
            for (const option of options) expect(optionText(options, option.value)).toBe(option.label);
        }
    });
});

describe('toLocalInput', () => {
    test('returns an empty string for a missing or invalid value', () => {
        expect(toLocalInput(null)).toBe('');
        expect(toLocalInput('')).toBe('');
        expect(toLocalInput('not-a-date')).toBe('');
    });

    test('formats an ISO timestamp as yyyy-mm-ddThh:mm in local time', () => {
        const iso = '2026-12-21T14:07:00.000Z';
        const date = new Date(iso);
        const pad = (n: number) => String(n).padStart(2, '0');
        const expected = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

        expect(toLocalInput(iso)).toBe(expected);
        expect(toLocalInput(iso)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    });

    test('pads single-digit month, day, hour and minute', () => {
        const iso = '2026-01-02T03:04:00.000Z';
        const date = new Date(iso);
        const pad = (n: number) => String(n).padStart(2, '0');
        const expected = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

        expect(toLocalInput(iso)).toBe(expected);
    });
});

describe('fromLocalInput', () => {
    test('returns null for a blank or invalid value', () => {
        expect(fromLocalInput('')).toBeNull();
        expect(fromLocalInput('   ')).toBeNull();
        expect(fromLocalInput('never')).toBeNull();
    });

    test('round-trips a value produced by toLocalInput back to its ISO instant', () => {
        const iso = '2026-12-21T14:07:00.000Z';
        const local = toLocalInput(iso);

        expect(fromLocalInput(local)).toBe(new Date(local).toISOString());
    });

    test('parses a datetime-local value as local time and returns an ISO timestamp', () => {
        const value = '2026-06-15T09:30';

        expect(fromLocalInput(value)).toBe(new Date(value).toISOString());
        expect(fromLocalInput(value)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    });
});

describe('expiryText', () => {
    test('says Permanent for a permanent announcement, whatever expiresAt holds', () => {
        expect(expiryText(true, null)).toBe('Permanent');
        expect(expiryText(true, '2026-12-31T00:00:00.000Z')).toBe('Permanent');
    });

    test('says No expiry when no usable timestamp is set', () => {
        expect(expiryText(false, null)).toBe('No expiry');
        expect(expiryText(false, 'not-a-date')).toBe('No expiry');
    });

    test('renders an Expires label for a valid timestamp', () => {
        const text = expiryText(false, '2026-12-31T12:00:00.000Z');

        expect(text.startsWith('Expires ')).toBe(true);
        expect(text.replace('Expires ', '')).not.toBe('');
    });

    test('formats the expiry with the medium date and short time style', () => {
        const iso = '2026-12-31T12:00:00.000Z';
        const expected = new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

        expect(expiryText(false, iso)).toBe('Expires ' + expected);
    });
});

describe('targetSummary', () => {
    test('says Every node and egg for all-empty or null selections', () => {
        expect(targetSummary(null, null)).toBe('Every node and egg');
        expect(targetSummary([], [])).toBe('Every node and egg');
        expect(targetSummary([], [])).toBe('Every node and egg');
    });

    test('singulars and plurals nodes and eggs', () => {
        expect(targetSummary([1], null)).toBe('1 node');
        expect(targetSummary([1, 2, 3], null)).toBe('3 nodes');
        expect(targetSummary(null, [9])).toBe('1 egg');
        expect(targetSummary(null, [9, 10])).toBe('2 eggs');
    });

    test('joins both selections with a middle dot', () => {
        expect(targetSummary([1], [9])).toBe('1 node · 1 egg');
        expect(targetSummary([1, 2], [9, 10])).toBe('2 nodes · 2 eggs');
    });
});

describe('LINK_SHAPE', () => {
    test.each(['/store', '/store/plan?x=1#top', 'https://example.com/a', 'http://example.com/b?c=d'])(
        'accepts %s',
        (link) => {
            expect(LINK_SHAPE.test(link)).toBe(true);
        }
    );

    test.each([
        '//evil.example',
        'javascript:alert(1)',
        'https://',
        'ftp://example.com',
        'store',
        '',
        // anchored at both ends: trailing junk is not a valid link
        'https://example.com path',
        'https://example.com/x ',
        '/store extra',
        '/store\nsecond-line',
    ])('refuses %s', (link) => {
        expect(LINK_SHAPE.test(link)).toBe(false);
    });
});

describe('announcement icon catalogue', () => {
    test('every declared icon name has a mapped icon choice in the same order', () => {
        expect(ANNOUNCEMENT_ICON_CHOICES.map((choice) => choice.name)).toEqual([...ANNOUNCEMENT_ICON_NAMES]);
        expect(
            ANNOUNCEMENT_ICON_CHOICES.every(
                (choice) => typeof choice.icon === 'object' || typeof choice.icon === 'function'
            )
        ).toBe(true);
    });

    test('the query keys are stable tuples so caches invalidate by name', () => {
        expect(TARGETS_QUERY_KEY).toEqual(['plasma-editor', 'announcement-targets']);
    });
});
