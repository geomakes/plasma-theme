<?php

declare(strict_types=1);

namespace Plasma\Billing;

use Plasma\Egress\JsonPayload;

/** Turns a Paymenter plan's period and unit into "Every 3 Months". */
final class BillingCycle
{
    /** @param array<array-key, mixed> $plan */
    public static function describe(array $plan): ?string
    {
        $period = JsonPayload::text($plan, 'billing_period');
        $unit = mb_strtolower(JsonPayload::text($plan, 'billing_unit', 'time_interval') ?? '');
        $count = $period !== null && ctype_digit($period) ? (int) $period : 0;

        if ($count > 0 && $unit !== '') {
            $singular = ucfirst(mb_rtrim($unit, 's'));

            return sprintf('Every %d %s', $count, $count === 1 ? $singular : $singular.'s');
        }

        $name = JsonPayload::text($plan, 'name');
        if ($name !== null) {
            return $name;
        }

        return match (str_replace('_', '-', mb_strtolower(JsonPayload::text($plan, 'type') ?? ''))) {
            'free' => 'Free',
            'one-time' => 'One time',
            default => null,
        };
    }
}
