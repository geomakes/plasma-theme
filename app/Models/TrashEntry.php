<?php

declare(strict_types=1);

namespace Plasma\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Override;

/**
 * An item Plasma moved into a server's trash folder.
 *
 * @property int $id
 * @property int $server_id
 * @property string $trash_name
 * @property string $original_directory
 * @property string $original_name
 * @property CarbonImmutable $trashed_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
#[Fillable([
    'server_id',
    'trash_name',
    'original_directory',
    'original_name',
    'trashed_at',
])]
#[Table(name: 'plasma_trash_entries')]
final class TrashEntry extends Model
{
    /** @return array<string, string> */
    #[Override]
    protected function casts(): array
    {
        return [
            'server_id' => 'integer',
            'trashed_at' => 'immutable_datetime',
        ];
    }
}
