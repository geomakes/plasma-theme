<?php

declare(strict_types=1);

namespace Plasma\Tests\Support;

use Override;
use Plasma\Egress\EgressPolicy;

/** Test-only policy: lets SafeHttpClient talk plain http to a local test server. */
final class LoopbackTestPolicy implements EgressPolicy
{
    #[Override]
    public function allowsScheme(string $scheme): bool
    {
        return $scheme === 'http';
    }

    #[Override]
    public function allowsAddress(string $ip): bool
    {
        return $ip === '127.0.0.1';
    }
}
