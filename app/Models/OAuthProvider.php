<?php

declare(strict_types=1);

namespace Plasma\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Override;
use Plasma\OAuth\OAuthProviderType;
use Plasma\PlasmaExtension;

/**
 * An identity provider an administrator configured. client_secret is stored with the
 * Eloquent `encrypted` cast (APP_KEY) and never leaves the server.
 *
 * @property int $id
 * @property string $provider_key
 * @property OAuthProviderType $provider_type
 * @property string $client_id
 * @property string|null $client_secret
 * @property bool $enabled
 * @property int $order
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
#[Fillable([
    'provider_key',
    'provider_type',
    'client_id',
    'client_secret',
    'enabled',
    'order',
])]
#[Hidden(['client_secret'])]
#[Table(name: 'plasma_oauth_providers')]
final class OAuthProvider extends Model
{
    /** @var array<string, mixed> */
    protected $attributes = [
        'enabled' => true,
        'order' => 0,
    ];

    /** @return array<string, string> */
    #[Override]
    protected function casts(): array
    {
        return [
            'provider_type' => OAuthProviderType::class,
            'client_secret' => 'encrypted',
            'enabled' => 'boolean',
            'order' => 'integer',
        ];
    }

    /** The only redirect URI Plasma accepts for this provider (`/plasma/oauth/{key}/callback`). */
    public static function callbackUrlFor(OAuthProviderType $type): string
    {
        return url('/'.PlasmaExtension::ROOT_PREFIX.'/oauth/'.$type->key().'/callback');
    }

    /** @return HasMany<UserOAuthIdentity, $this> */
    public function identities(): HasMany
    {
        return $this->hasMany(UserOAuthIdentity::class, 'oauth_provider_id');
    }

    public function callbackUrl(): string
    {
        return self::callbackUrlFor($this->provider_type);
    }

    public function hasClientSecret(): bool
    {
        return is_string($this->client_secret) && $this->client_secret !== '';
    }
}
