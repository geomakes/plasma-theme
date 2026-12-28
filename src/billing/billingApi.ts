import { z } from '../core/zod';
import { useQuery } from '@tanstack/react-query';
import { serverApiPath } from '../core/api/endpoints';
import { getJson } from '../core/api/request';

/*
 * The billing summary endpoint: 200 with the plan when the server's owner has billing set up,
 * 403 for anyone but the owner, 502 (JSON body) when the billing platform cannot be reached.
 */

const optionalText = z.string().nullable().optional();

export const billingSummarySchema = z.object({
    enabled: z.boolean(),
    configured: z.boolean().optional(),
    platform: z.string().optional(),
    serviceId: z
        .union([z.string(), z.number()])
        .transform((value) => String(value))
        .nullable()
        .optional(),
    productName: optionalText,
    planName: optionalText,
    status: optionalText,
    amount: optionalText,
    billingCycle: optionalText,
    billingEmail: optionalText,
    nextDueDate: optionalText,
    renewsAt: optionalText,
    expiresAt: optionalText,
    viewUrl: optionalText,
    error: optionalText,
});

export type BillingSummary = z.output<typeof billingSummarySchema>;

export function billingQueryKey(serverUuid: string) {
    return ['plasma', 'billing', serverUuid] as const;
}

export async function fetchBilling(serverUuid: string): Promise<BillingSummary> {
    return getJson(serverApiPath(serverUuid, 'billing'), billingSummarySchema);
}

/** Billing is only requested while the card is enabled and the viewer owns the server. */
export function useBilling(serverUuid: string, enabled: boolean) {
    return useQuery({
        queryKey: billingQueryKey(serverUuid),
        queryFn: () => fetchBilling(serverUuid),
        enabled: enabled && serverUuid !== '',
        retry: false,
        staleTime: 60_000,
    });
}
