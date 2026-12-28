<?php

declare(strict_types=1);

namespace Plasma\Egress;

use Override;

/** Production policy: https only, public unicast addresses only. No override exists. */
final class PublicHttpsPolicy implements EgressPolicy
{
    #[Override]
    public function allowsScheme(string $scheme): bool
    {
        return mb_strtolower($scheme) === 'https';
    }

    #[Override]
    public function allowsAddress(string $ip): bool
    {
        return IpAddressClassifier::isPublic($ip);
    }
}
