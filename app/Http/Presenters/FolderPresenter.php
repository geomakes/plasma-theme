<?php

declare(strict_types=1);

namespace Plasma\Http\Presenters;

use Illuminate\Database\Eloquent\Collection;
use Plasma\Models\ServerFolder;
use Pterodactyl\Models\Server;

/** Folders as nested payloads, children built from an already loaded flat list. */
final class FolderPresenter
{
    /**
     * @param  Collection<int, ServerFolder>  $folders
     * @return list<array<string, mixed>>
     */
    public static function tree(Collection $folders, ?int $parentId = null): array
    {
        return array_values($folders
            ->filter(fn (ServerFolder $folder): bool => $folder->parent_id === $parentId)
            ->map(fn (ServerFolder $folder): array => self::present($folder, self::tree($folders, $folder->id)))
            ->all());
    }

    /**
     * @param  list<array<string, mixed>>  $children
     * @return array<string, mixed>
     */
    public static function present(ServerFolder $folder, array $children = []): array
    {
        $servers = $folder->relationLoaded('servers') ? $folder->servers : new Collection;

        return [
            'id' => $folder->id,
            'parent_id' => $folder->parent_id,
            'name' => $folder->name,
            'slug' => $folder->slug,
            'color' => $folder->color,
            'sort_order' => $folder->sort_order,
            'children' => $children,
            'servers' => $servers->map(fn (Server $server): array => [
                'id' => $server->id,
                'uuid' => $server->uuid,
                'name' => $server->name,
                'sort_order' => self::pivotOrder($server),
            ])->values()->all(),
            'server_count' => $servers->count(),
        ];
    }

    private static function pivotOrder(Server $server): int
    {
        $pivot = $server->getRelationValue('pivot');
        $order = is_object($pivot) ? ($pivot->sort_order ?? 0) : 0;

        return is_numeric($order) ? (int) $order : 0;
    }
}
