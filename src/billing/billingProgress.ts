import type { StatusTone } from '../overview/serverState';

/*
 * Billing date maths shared by the sidebar card and the RAM upgrade alert. The
 * period starts one billing cycle before the renewal; unparsable dates are guarded.
 */

export interface BillingSchedule {
    readonly renewsAt?: string | null | undefined;
    readonly billingCycle?: string | null | undefined;
}

export interface BillingProgress {
    /** 0..100 of the current billing period elapsed; 100 once overdue. */
    readonly progress: number;
    readonly overdue: boolean;
    readonly renewalLabel: string;
    readonly daysLabel: string;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A date without a time is that calendar day here; `new Date` alone reads it as UTC midnight. */
function parseDate(clean: string): Date {
    return new Date(DATE_ONLY.test(clean) ? `${clean}T00:00:00` : clean);
}

export function parseRenewalDate(value: string | null | undefined): Date | null {
    const clean = (value ?? '').trim();
    if (clean === '') return null;
    const parsed = parseDate(clean);
    if (Number.isNaN(parsed.getTime())) return null;
    parsed.setHours(0, 0, 0, 0);

    return parsed;
}

/** Splits "every 3 months" into `{ count: 3, unit: 'month' }` without backtracking regexes. */
function periodParts(normalised: string): { count: number; unit: string } {
    const digits = /\d+/.exec(normalised);
    const parsed = digits === null ? Number.NaN : Number.parseInt(digits[0], 10);
    const rest = digits === null ? normalised : normalised.slice((digits.index ?? 0) + digits[0].length).trimStart();
    const unit = ['month', 'year', 'week', 'day'].find((candidate) => rest.startsWith(candidate)) ?? '';

    return { count: Number.isFinite(parsed) && parsed > 0 ? parsed : 1, unit };
}

/** The date one billing cycle before the renewal date; unknown cycles count as one month. */
export function subtractBillingPeriod(renewalDate: Date, cycle: string | null | undefined): Date {
    const normalised = (cycle ?? '').trim().toLowerCase();
    const start = new Date(renewalDate);
    const { count, unit } = periodParts(normalised);

    // Compound cycles are checked before the plain unit words: "semi-annual" contains "annual"
    // and "quarterly" is not a month count, so their order decides the period.
    if (normalised.includes('semi')) {
        start.setMonth(start.getMonth() - 6);
    } else if (normalised.includes('quarter')) {
        start.setMonth(start.getMonth() - 3);
    } else if (normalised.includes('biennial')) {
        start.setFullYear(start.getFullYear() - 2);
    } else if (normalised.includes('triennial')) {
        start.setFullYear(start.getFullYear() - 3);
    } else if (unit === 'month' || normalised.includes('month')) {
        start.setMonth(start.getMonth() - count);
    } else if (unit === 'year' || normalised.includes('year') || normalised.includes('annual')) {
        start.setFullYear(start.getFullYear() - count);
    } else if (unit === 'week' || normalised.includes('week')) {
        start.setDate(start.getDate() - count * 7);
    } else if (
        unit === 'day' ||
        ((normalised.includes('daily') || normalised.includes('day')) && !normalised.includes('today'))
    ) {
        start.setDate(start.getDate() - count);
    } else {
        start.setMonth(start.getMonth() - 1);
    }

    return start;
}

export function billingProgress(schedule: BillingSchedule, now = new Date()): BillingProgress | null {
    const renewalDate = parseRenewalDate(schedule.renewsAt);
    if (renewalDate === null) return null;
    const periodStart = subtractBillingPeriod(renewalDate, schedule.billingCycle);
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const totalMs = renewalDate.getTime() - periodStart.getTime();
    if (totalMs <= 0) return null;
    const daysRemaining = Math.ceil((renewalDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    const overdue = daysRemaining < 0;
    let daysLabel = 'Renews today';
    if (overdue) {
        const days = Math.abs(daysRemaining);
        daysLabel = `${days} day${days === 1 ? '' : 's'} overdue`;
    } else if (daysRemaining === 1) {
        daysLabel = '1 day left';
    } else if (daysRemaining > 1) {
        daysLabel = `${daysRemaining} days left`;
    }

    return {
        progress: overdue
            ? 100
            : Math.min(100, Math.max(0, ((today.getTime() - periodStart.getTime()) / totalMs) * 100)),
        overdue,
        renewalLabel: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(renewalDate),
        daysLabel,
    };
}

export function formatBillingValue(value: string | null | undefined, fallback = 'Not available'): string {
    const clean = (value ?? '').trim();

    return clean.length > 0 ? clean : fallback;
}

export function formatBillingDate(value: string | null | undefined): string {
    const clean = (value ?? '').trim();
    if (clean === '') return 'Not available';
    const parsed = parseDate(clean);
    if (Number.isNaN(parsed.getTime())) return clean;

    return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(parsed);
}

/** The word beside a billing status and the semantic tone it is shown in. */
export function billingStatusTone(status: string | null | undefined): StatusTone {
    const value = (status ?? '').trim().toLowerCase();
    if (['active', 'running', 'paid'].includes(value)) return 'success';
    if (['pending', 'unpaid', 'overdue'].includes(value)) return 'warning';
    if (['suspended', 'cancelled', 'canceled', 'terminated', 'fraud', 'unavailable'].includes(value)) return 'danger';

    return 'neutral';
}
