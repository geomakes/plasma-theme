<?php

declare(strict_types=1);

namespace Plasma\OAuth;

use RuntimeException;
use Throwable;

/**
 * An OAuth flow that ended without signing in or linking. Only the fixed `reason` code reaches the
 * browser (as `?oauth_error=<code>`); provider-supplied text is never reflected.
 */
final class OAuthFailure extends RuntimeException
{
    public const string DENIED = 'denied';

    public const string EXPIRED = 'expired';

    public const string UNAVAILABLE = 'unavailable';

    public const string NO_ACCOUNT = 'no_account';

    public const string ALREADY_LINKED = 'already_linked';

    public const string FAILED = 'failed';

    public const string TWO_FACTOR = 'two_factor';

    private function __construct(public readonly string $reason, ?Throwable $previous = null)
    {
        parent::__construct('OAuth flow ended: '.$reason, 0, $previous);
    }

    public static function because(string $code, ?Throwable $previous = null): self
    {
        return new self($code, $previous);
    }
}
