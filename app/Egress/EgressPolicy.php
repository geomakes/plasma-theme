<?php

declare(strict_types=1);

namespace Plasma\Egress;

/** Which outbound destinations SafeHttpClient may contact. */
interface EgressPolicy
{
    public function allowsScheme(string $scheme): bool;

    public function allowsAddress(string $ip): bool;
}
