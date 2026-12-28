<?php

declare(strict_types=1);

namespace Plasma\Egress;

interface HostResolver
{
    /** @return list<string> every A and AAAA address of the host (the host itself when it is an IP literal) */
    public function resolve(string $host): array;
}
