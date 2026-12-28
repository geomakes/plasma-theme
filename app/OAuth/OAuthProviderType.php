<?php

declare(strict_types=1);

namespace Plasma\OAuth;

/**
 * The identity providers Plasma supports. Endpoints are fixed here (never configurable), so
 * administrators cannot point token or profile requests at arbitrary hosts.
 */
enum OAuthProviderType: string
{
    case Discord = 'discord';
    case Google = 'google';

    public function label(): string
    {
        return match ($this) {
            self::Discord => 'Discord',
            self::Google => 'Google',
        };
    }

    /** The provider key used in URLs (`/plasma/oauth/{key}`). */
    public function key(): string
    {
        return $this->value;
    }

    public function authorizationUrl(): string
    {
        return match ($this) {
            self::Discord => 'https://discord.com/oauth2/authorize',
            self::Google => 'https://accounts.google.com/o/oauth2/v2/auth',
        };
    }

    public function tokenUrl(): string
    {
        return match ($this) {
            self::Discord => 'https://discord.com/api/oauth2/token',
            self::Google => 'https://oauth2.googleapis.com/token',
        };
    }

    public function profileUrl(): string
    {
        return match ($this) {
            self::Discord => 'https://discord.com/api/users/@me',
            self::Google => 'https://www.googleapis.com/oauth2/v3/userinfo',
        };
    }

    public function scopes(): string
    {
        return match ($this) {
            self::Discord => 'identify email',
            self::Google => 'openid email profile',
        };
    }

    /** Profile field holding the stable account id. */
    public function idField(): string
    {
        return match ($this) {
            self::Discord => 'id',
            self::Google => 'sub',
        };
    }

    /** Profile field that is `true` only when the provider verified the e-mail address. */
    public function emailVerifiedField(): string
    {
        return match ($this) {
            self::Discord => 'verified',
            self::Google => 'email_verified',
        };
    }

    /** @return list<string> profile fields tried in order for a display name */
    public function nameFields(): array
    {
        return match ($this) {
            self::Discord => ['global_name', 'username'],
            self::Google => ['name'],
        };
    }

    public function icon(): string
    {
        return $this->value;
    }

    public function buttonColour(): string
    {
        return match ($this) {
            self::Discord => '#5865F2',
            self::Google => '#ffffff',
        };
    }
}
