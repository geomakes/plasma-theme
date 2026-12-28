<?php

declare(strict_types=1);

namespace Plasma\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\Pivot;
use Override;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;

/**
 * A user's own folder for grouping servers on the dashboard.
 *
 * @property int $id
 * @property int $user_id
 * @property int|null $parent_id
 * @property string $name
 * @property string|null $slug
 * @property string $color
 * @property int $sort_order
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read Collection<int, ServerFolder> $children
 * @property-read Collection<int, Server> $servers
 */
#[Fillable([
    'parent_id',
    'name',
    'slug',
    'color',
    'sort_order',
])]
#[Table(name: 'plasma_folders')]
final class ServerFolder extends Model
{
    public const string PIVOT_TABLE = 'plasma_folder_servers';

    /** @var array<string, mixed> */
    protected $attributes = ['sort_order' => 0];

    /** @return array<string, string> */
    #[Override]
    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'parent_id' => 'integer',
            'sort_order' => 'integer',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<self, $this> */
    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')->orderBy('sort_order');
    }

    /** @return BelongsToMany<Server, $this, Pivot> */
    public function servers(): BelongsToMany
    {
        return $this->belongsToMany(Server::class, self::PIVOT_TABLE, 'folder_id', 'server_id')
            ->withPivot('sort_order')
            ->withTimestamps()
            ->orderByPivot('sort_order');
    }
}
