<?php

declare(strict_types=1);

namespace Plasma\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Override;
use Pterodactyl\Models\User;

/**
 * A panel user's link to an account at an identity provider.
 *
 * @property int $id
 * @property int $user_id
 * @property int $oauth_provider_id
 * @property string $provider_user_id
 * @property string|null $provider_email
 * @property string|null $provider_name
 * @property string|null $provider_avatar
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read User $user
 * @property-read OAuthProvider|null $provider
 */
#[Fillable([
    'provider_user_id',
    'provider_email',
    'provider_name',
    'provider_avatar',
])]
#[Table(name: 'plasma_user_oauth_identities')]
final class UserOAuthIdentity extends Model
{
    /** @return array<string, string> */
    #[Override]
    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'oauth_provider_id' => 'integer',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<OAuthProvider, $this> */
    public function provider(): BelongsTo
    {
        return $this->belongsTo(OAuthProvider::class, 'oauth_provider_id');
    }
}
