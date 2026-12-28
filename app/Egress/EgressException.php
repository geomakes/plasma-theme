<?php

declare(strict_types=1);

namespace Plasma\Egress;

use RuntimeException;
use Throwable;

/**
 * An outbound request was refused by the egress policy or did not produce a usable answer.
 * Messages are fixed strings: upstream bodies, credentials and URLs with secrets never
 * appear in them.
 */
final class EgressException extends RuntimeException
{
    public static function blocked(string $reason): self
    {
        return new self('Outbound request blocked: '.$reason.'.');
    }

    public static function failed(string $reason, ?Throwable $previous = null): self
    {
        return new self('Outbound request failed: '.$reason.'.', 0, $previous);
    }
}
