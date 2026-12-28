<?php

declare(strict_types=1);

namespace Plasma\Validation;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Override;
use Plasma\Security\UrlPolicy;

/** The base URL of a WHMCS or Paymenter installation: https only, no query or fragment. */
final class BillingEndpointUrl implements ValidationRule
{
    #[Override]
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || ! UrlPolicy::isBillingEndpoint($value)) {
            $fail('The :attribute must be an https:// URL without credentials, query or fragment.');
        }
    }
}
