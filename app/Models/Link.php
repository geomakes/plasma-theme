<?php

declare(strict_types=1);

namespace Plasma\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Override;

/**
 * A navigation entry: a link, a dropdown holding links, or a badge attached to a page.
 *
 * @property int $id
 * @property string $type
 * @property string $scope
 * @property int|null $parent_id
 * @property string $label
 * @property string $url
 * @property string|null $icon
 * @property bool $new_tab
 * @property bool $enabled
 * @property string|null $permission
 * @property int $order
 * @property string|null $badge_text
 * @property string|null $badge_background
 * @property string|null $badge_color
 * @property string|null $badge_icon
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read Collection<int, Link> $children
 */
#[Fillable([
    'type',
    'scope',
    'parent_id',
    'label',
    'url',
    'icon',
    'new_tab',
    'enabled',
    'permission',
    'order',
    'badge_text',
    'badge_background',
    'badge_color',
    'badge_icon',
])]
#[Table(name: 'plasma_links')]
final class Link extends Model
{
    public const string TYPE_LINK = 'link';

    public const string TYPE_DROPDOWN = 'dropdown';

    public const string TYPE_BADGE = 'badge';

    public const array TYPES = [self::TYPE_LINK, self::TYPE_DROPDOWN, self::TYPE_BADGE];

    public const array SCOPES = ['dashboard', 'account', 'server', 'always'];

    /** @var array<string, mixed> */
    protected $attributes = [
        'type' => self::TYPE_LINK,
        'scope' => 'always',
        'new_tab' => false,
        'enabled' => true,
        'order' => 0,
    ];

    /** @return array<string, string> */
    #[Override]
    protected function casts(): array
    {
        return [
            'parent_id' => 'integer',
            'new_tab' => 'boolean',
            'enabled' => 'boolean',
            'order' => 'integer',
        ];
    }

    /** @return BelongsTo<self, $this> */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    /** @return HasMany<self, $this> */
    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')->orderBy('order')->orderBy('id');
    }
}
