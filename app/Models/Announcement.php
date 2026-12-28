<?php

declare(strict_types=1);

namespace Plasma\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Override;

/**
 * @property int $id
 * @property bool $enabled
 * @property string $variation
 * @property string $placement
 * @property string $type
 * @property string $icon
 * @property string|null $title
 * @property string|null $text
 * @property string|null $button_label
 * @property string|null $button_link
 * @property list<int>|null $egg_ids
 * @property list<int>|null $node_ids
 * @property bool $is_permanent
 * @property CarbonImmutable|null $expires_at
 * @property int $order
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
#[Fillable([
    'enabled',
    'variation',
    'placement',
    'type',
    'icon',
    'title',
    'text',
    'button_label',
    'button_link',
    'egg_ids',
    'node_ids',
    'is_permanent',
    'expires_at',
    'order',
])]
#[Table(name: 'plasma_announcements')]
final class Announcement extends Model
{
    /** @var array<string, mixed> */
    protected $attributes = [
        'enabled' => true,
        'is_permanent' => true,
        'order' => 0,
    ];

    /** @return array<string, string> */
    #[Override]
    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'egg_ids' => 'array',
            'node_ids' => 'array',
            'is_permanent' => 'boolean',
            'expires_at' => 'immutable_datetime',
            'order' => 'integer',
        ];
    }

    /**
     * Enabled and either permanent or not yet expired.
     *
     * @param  Builder<self>  $query
     */
    #[Scope]
    protected function active(Builder $query): void
    {
        $query->where('enabled', true)->where(function (Builder $visible): void {
            $visible->where('is_permanent', true)->orWhereNull('expires_at')->orWhere('expires_at', '>', now());
        });
    }

    /**
     * Targets every node, or lists this one.
     *
     * @param  Builder<self>  $query
     */
    #[Scope]
    protected function forNode(Builder $query, int $nodeId): void
    {
        $query->where(function (Builder $target) use ($nodeId): void {
            $target->whereNull('node_ids')->orWhereJsonLength('node_ids', 0)->orWhereJsonContains('node_ids', $nodeId);
        });
    }

    /**
     * Targets every egg, or lists this one.
     *
     * @param  Builder<self>  $query
     */
    #[Scope]
    protected function forEgg(Builder $query, int $eggId): void
    {
        $query->where(function (Builder $target) use ($eggId): void {
            $target->whereNull('egg_ids')->orWhereJsonLength('egg_ids', 0)->orWhereJsonContains('egg_ids', $eggId);
        });
    }
}
