import { afterEach, describe, expect, test, vi } from 'vitest';
import {
    billingProgress,
    billingStatusTone,
    formatBillingDate,
    formatBillingValue,
    parseRenewalDate,
    subtractBillingPeriod,
} from './billingProgress';

/*
 * Billing date maths shared by the sidebar card and the RAM-upgrade alert. The renewal date is a
 * plain date (midnight local time), the period start is one cycle before it, and the progress is
 * 0..100 of that window; once overdue it pins to 100. All fixtures use local Date constructors so
 * the assertions do not depend on the machine timezone.
 */

describe('parseRenewalDate', () => {
    test('returns null for missing, blank or unparsable values', () => {
        expect(parseRenewalDate(null)).toBeNull();
        expect(parseRenewalDate(undefined)).toBeNull();
        expect(parseRenewalDate('')).toBeNull();
        expect(parseRenewalDate('   ')).toBeNull();
        expect(parseRenewalDate('not-a-date')).toBeNull();
    });

    test('parses an ISO timestamp to local midnight', () => {
        const parsed = parseRenewalDate('2026-12-21T14:45:00.000Z');

        expect(parsed).not.toBeNull();
        expect(parsed?.getHours()).toBe(0);
        expect(parsed?.getMinutes()).toBe(0);
        expect(parsed?.getSeconds()).toBe(0);
        expect(parsed?.getMilliseconds()).toBe(0);
    });
});

describe('subtractBillingPeriod', () => {
    const renewal = new Date(2026, 11, 21); // 21 Dec 2026, local midnight

    const cases: [string | null | undefined, Date][] = [
        ['monthly', new Date(2026, 10, 21)],
        ['Monthly', new Date(2026, 10, 21)],
        ['1 month', new Date(2026, 10, 21)],
        ['3 months', new Date(2026, 8, 21)],
        ['quarterly', new Date(2026, 8, 21)],
        ['annual', new Date(2025, 11, 21)],
        ['yearly', new Date(2025, 11, 21)],
        ['1 year', new Date(2025, 11, 21)],
        ['2 years', new Date(2024, 11, 21)],
        ['biennial', new Date(2024, 11, 21)],
        ['triennial', new Date(2023, 11, 21)],
        ['weekly', new Date(2026, 11, 14)],
        ['1 week', new Date(2026, 11, 14)],
        ['daily', new Date(2026, 11, 20)],
        ['7 days', new Date(2026, 11, 14)],
        ['semi-annual', new Date(2026, 5, 21)],
        ['semi annual', new Date(2026, 5, 21)],
        ['biennial', new Date(2024, 11, 21)],
        ['12 months', new Date(2025, 11, 21)],
        ['every 3 months', new Date(2026, 8, 21)],
        ['30 days', new Date(2026, 10, 21)],
        ['0 months', new Date(2026, 10, 21)],
        [' 2 years ', new Date(2024, 11, 21)],
        // Unknown cycles count as one month; "today" is not a "day" cycle.
        ['lifetime', new Date(2026, 10, 21)],
        ['', new Date(2026, 10, 21)],
        [null, new Date(2026, 10, 21)],
        ['today', new Date(2026, 10, 21)],
    ];

    test.each(cases)('cycle %s subtracts the expected period', (cycle, expected) => {
        expect(subtractBillingPeriod(renewal, cycle).getTime()).toBe(expected.getTime());
    });

    test('does not mutate the renewal date', () => {
        const source = new Date(renewal);
        subtractBillingPeriod(source, 'monthly');

        expect(source.getTime()).toBe(renewal.getTime());
    });
});

describe('billingProgress', () => {
    const renewsAt = new Date(2026, 11, 21).toISOString(); // local midnight of 21 Dec 2026

    test('returns null for an unparsable renewal date', () => {
        expect(billingProgress({ renewsAt: 'nope', billingCycle: 'monthly' }, new Date(2026, 11, 1))).toBeNull();
        expect(billingProgress({ renewsAt: null, billingCycle: 'monthly' }, new Date(2026, 11, 1))).toBeNull();
    });

    test('reports the elapsed share of a monthly period as days left', () => {
        const progress = billingProgress({ renewsAt, billingCycle: 'monthly' }, new Date(2026, 11, 1));

        expect(progress).not.toBeNull();
        expect(progress?.overdue).toBe(false);
        expect(progress?.daysLabel).toBe('20 days left');
        expect(progress?.progress).toBeCloseTo((10 / 30) * 100, 5);
        expect(progress?.renewalLabel).toBe(
            new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(2026, 11, 21))
        );
    });

    test('says "Renews today" on the renewal date and pins progress at 100', () => {
        const progress = billingProgress({ renewsAt, billingCycle: 'monthly' }, new Date(2026, 11, 21));

        expect(progress?.overdue).toBe(false);
        expect(progress?.daysLabel).toBe('Renews today');
        expect(progress?.progress).toBe(100);
    });

    test('uses the singular form one day before and one day overdue', () => {
        expect(billingProgress({ renewsAt, billingCycle: 'monthly' }, new Date(2026, 11, 20))?.daysLabel).toBe(
            '1 day left'
        );
        expect(billingProgress({ renewsAt, billingCycle: 'monthly' }, new Date(2026, 11, 22))?.daysLabel).toBe(
            '1 day overdue'
        );
    });

    test('is overdue past the renewal date: progress 100 and days overdue', () => {
        const progress = billingProgress({ renewsAt, billingCycle: 'monthly' }, new Date(2026, 11, 25));

        expect(progress?.overdue).toBe(true);
        expect(progress?.progress).toBe(100);
        expect(progress?.daysLabel).toBe('4 days overdue');
    });

    test('measures the period from local midnight even when now has a time of day', () => {
        const progress = billingProgress({ renewsAt, billingCycle: 'monthly' }, new Date(2026, 11, 2, 15, 30));

        // 11 of the 30 days of the period have elapsed at local midnight of 2 Dec.
        expect(progress?.daysLabel).toBe('19 days left');
        expect(progress?.progress).toBeCloseTo((11 / 30) * 100, 2);
    });

    test('annual cycles measure progress from a year earlier', () => {
        const progress = billingProgress({ renewsAt, billingCycle: 'annual' }, new Date(2026, 5, 21));

        expect(progress?.overdue).toBe(false);
        // 21 Jun 2026 is ~182 days into the 365-day window from 21 Dec 2025.
        expect(progress?.progress).toBeGreaterThan(49);
        expect(progress?.progress).toBeLessThan(51);
    });
});

describe('billing value formatting', () => {
    test('formatBillingValue trims and falls back when empty', () => {
        expect(formatBillingValue('  Game S  ')).toBe('Game S');
        expect(formatBillingValue('')).toBe('Not available');
        expect(formatBillingValue('   ')).toBe('Not available');
        expect(formatBillingValue(null)).toBe('Not available');
        expect(formatBillingValue(undefined, '—')).toBe('—');
    });

    test('formatBillingDate formats valid dates and leaves unparsable text as-is', () => {
        const formatted = new Intl.DateTimeFormat(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        }).format(new Date(2027, 0, 18));

        expect(formatBillingDate(new Date(2027, 0, 18).toISOString())).toBe(formatted);
        expect(formatBillingDate(`  ${new Date(2027, 0, 18).toISOString()}  `)).toBe(formatted);
        expect(formatBillingDate('Not a date')).toBe('Not a date');
        expect(formatBillingDate('')).toBe('Not available');
        expect(formatBillingDate(null)).toBe('Not available');
    });
});

describe('billingStatusTone', () => {
    test.each([
        ['Active', 'success'],
        ['running', 'success'],
        [' PAID ', 'success'],
        ['Pending', 'warning'],
        ['unpaid', 'warning'],
        ['Overdue', 'warning'],
        ['Suspended', 'danger'],
        ['cancelled', 'danger'],
        ['canceled', 'danger'],
        ['terminated', 'danger'],
        ['fraud', 'danger'],
        ['unavailable', 'danger'],
        ['', 'neutral'],
        [null, 'neutral'],
        [undefined, 'neutral'],
        ['something-else', 'neutral'],
    ] as const)('status %s → %s', (status, tone) => {
        expect(billingStatusTone(status)).toBe(tone);
    });
});

/** The backend sends plain dates (`Y-m-d`), which `new Date` reads as UTC midnight. */
describe('a plain renewal date is the same calendar day in every timezone', () => {
    afterEach(() => vi.unstubAllEnvs());

    test.each(['America/New_York', 'UTC', 'Pacific/Auckland'])('%s', (timezone) => {
        vi.stubEnv('TZ', timezone);
        const day = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

        expect(parseRenewalDate('2027-01-18')).toEqual(new Date(2027, 0, 18));
        expect(formatBillingDate('2027-01-18')).toBe(day.format(new Date(2027, 0, 18)));
        expect(
            billingProgress({ renewsAt: '2027-01-18', billingCycle: 'Monthly' }, new Date(2027, 0, 18, 9))
        ).toMatchObject({ daysLabel: 'Renews today', overdue: false });
    });
});

test('a cycle of zero days counts as one, so the period is never empty', () => {
    const progress = (day: number) =>
        billingProgress({ renewsAt: '2027-01-18', billingCycle: '0 days' }, new Date(2027, 0, day))?.progress;

    expect(progress(17)).toBe(0);
    expect(progress(18)).toBe(100);
});
