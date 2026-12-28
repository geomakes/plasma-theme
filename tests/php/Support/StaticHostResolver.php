<?php

declare(strict_types=1);

namespace Plasma\Tests\Support;

use Override;
use Plasma\Egress\HostResolver;

/** DNS answers fixed by the test: host => addresses, `*` for every other host. */
final readonly class StaticHostResolver implements HostResolver
{
    /** @param array<string, list<string>> $answers */
    public function __construct(private array $answers) {}

    #[Override]
    public function resolve(string $host): array
    {
        return $this->answers[$host] ?? $this->answers['*'] ?? [];
    }
}
