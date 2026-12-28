<?php

declare(strict_types=1);

namespace Plasma\OAuth;

/** The parts of a provider profile Plasma uses. */
final readonly class OAuthProfile
{
    public function __construct(
        public string $id,
        public ?string $email,
        public bool $emailVerified,
        public ?string $name,
        public ?string $avatarUrl,
    ) {}
}
