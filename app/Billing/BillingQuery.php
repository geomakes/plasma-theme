<?php

declare(strict_types=1);

namespace Plasma\Billing;

/** What a billing platform is asked: one service, on behalf of the server owner. */
final readonly class BillingQuery
{
    public function __construct(
        public string $baseUrl,
        public string $serviceId,
        public string $ownerEmail,
    ) {}

    /** The billing e-mail is shown only when it is the owner's own address. */
    public function ownEmailOrNull(?string $email): ?string
    {
        return $email !== null && mb_strtolower($email) === mb_strtolower($this->ownerEmail) ? $email : null;
    }
}
