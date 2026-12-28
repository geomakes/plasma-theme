<?php

declare(strict_types=1);

namespace Plasma\Billing;

use Plasma\Egress\EgressException;

interface BillingPlatform
{
    public function name(): string;

    public function hasCredentials(): bool;

    /**
     * @return array<string, string|bool|null> the billing summary of the service
     *
     * @throws EgressException
     */
    public function fetch(BillingQuery $query): array;
}
