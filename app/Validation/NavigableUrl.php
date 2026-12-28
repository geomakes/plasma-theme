<?php

declare(strict_types=1);

namespace Plasma\Validation;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Override;
use Plasma\Security\UrlPolicy;

/** A link target shown to users: a same-site path or an http(s) URL. */
final class NavigableUrl implements ValidationRule
{
    #[Override]
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || ! UrlPolicy::isNavigable($value)) {
            $fail('The :attribute must be a path starting with "/" or an http(s) URL.');
        }
    }
}
