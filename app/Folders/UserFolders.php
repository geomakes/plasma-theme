<?php

declare(strict_types=1);

namespace Plasma\Folders;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Plasma\Models\ServerFolder;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/**
 * Dashboard folders of one user. Every lookup is scoped to the user's own folders, and a
 * server can only be filed when the user can access it; other folders answer 404.
 */
final class UserFolders
{
    public const int MAX_FOLDERS = 25;

    /** @return Collection<int, ServerFolder> the user's folders, with the servers they may still access */
    public function all(User $user): Collection
    {
        $folders = ServerFolder::query()->where('user_id', $user->id)->orderBy('sort_order')->orderBy('id')->with('servers')->get();
        if ($user->root_admin) {
            return $folders;
        }

        $accessible = $user->accessibleServers()->get()->map(fn (Server $server): int => $server->id)->all();
        foreach ($folders as $folder) {
            $folder->setRelation('servers', $folder->servers->filter(fn (Server $server): bool => in_array($server->id, $accessible, true))->values());
        }

        return $folders;
    }

    /** @throws ModelNotFoundException<ServerFolder> */
    public function owned(User $user, int $folderId): ServerFolder
    {
        return ServerFolder::query()->where('user_id', $user->id)->whereKey($folderId)->firstOrFail();
    }

    /** @param array{name: string, slug?: string|null, color: string, parent_id?: int|null} $data */
    public function create(User $user, array $data): ServerFolder
    {
        return DB::transaction(function () use ($user, $data): ServerFolder {
            $count = ServerFolder::query()->where('user_id', $user->id)->lockForUpdate()->count();
            if ($count >= self::MAX_FOLDERS) {
                throw new AccessDeniedHttpException(sprintf('You can have up to %d folders.', self::MAX_FOLDERS));
            }

            $parentId = $data['parent_id'] ?? null;
            if ($parentId !== null) {
                $this->owned($user, $parentId);
            }

            $maxOrder = ServerFolder::query()->where('user_id', $user->id)->where('parent_id', $parentId)->max('sort_order');

            $folder = new ServerFolder([
                'parent_id' => $parentId,
                'name' => $data['name'],
                'slug' => isset($data['slug']) ? Str::slug($data['slug']) : null,
                'color' => $data['color'],
                'sort_order' => is_numeric($maxOrder) ? (int) $maxOrder + 1 : 0,
            ]);
            $folder->user_id = $user->id;
            $folder->save();

            return $folder;
        });
    }

    /** @param array{name?: string, slug?: string|null, color?: string, parent_id?: int|null, sort_order?: int} $data */
    public function update(User $user, ServerFolder $folder, array $data): ServerFolder
    {
        if (array_key_exists('slug', $data) && $data['slug'] !== null) {
            $data['slug'] = Str::slug($data['slug']);
        }

        if (array_key_exists('parent_id', $data) && $data['parent_id'] !== null) {
            if ($data['parent_id'] === $folder->id || in_array($data['parent_id'], $this->descendantIds($folder), true)) {
                throw ValidationException::withMessages(['parent_id' => 'A folder cannot be moved into itself or one of its own folders.']);
            }

            $this->owned($user, $data['parent_id']);
        }

        $folder->update($data);

        return $folder->refresh();
    }

    /** Files the server in this folder, taking it out of the user's other folders. */
    public function file(User $user, ServerFolder $folder, int $serverId): void
    {
        $server = $this->accessibleServer($user, $serverId);

        DB::transaction(function () use ($user, $folder, $server): void {
            DB::table(ServerFolder::PIVOT_TABLE)
                ->whereIn('folder_id', ServerFolder::query()->where('user_id', $user->id)->select('id'))
                ->where('server_id', $server->id)
                ->delete();

            $maxOrder = DB::table(ServerFolder::PIVOT_TABLE)->where('folder_id', $folder->id)->max('sort_order');
            $folder->servers()->attach($server->id, ['sort_order' => is_numeric($maxOrder) ? (int) $maxOrder + 1 : 0]);
        });
    }

    public function unfile(ServerFolder $folder, int $serverId): void
    {
        $folder->servers()->detach($serverId);
    }

    /** @return list<int> ids of servers the user filed and can still access */
    public function filedServerIds(User $user): array
    {
        $ids = [];
        foreach ($this->all($user) as $folder) {
            foreach ($folder->servers as $server) {
                $ids[$server->id] = $server->id;
            }
        }

        return array_values($ids);
    }

    /** @throws ModelNotFoundException<Server> */
    private function accessibleServer(User $user, int $serverId): Server
    {
        if ($user->root_admin) {
            return Server::query()->findOrFail($serverId);
        }

        $server = $user->accessibleServers()->where('servers.id', $serverId)->first();
        if (! $server instanceof Server) {
            throw (new ModelNotFoundException)->setModel(Server::class, [$serverId]);
        }

        return $server;
    }

    /** @return list<int> */
    private function descendantIds(ServerFolder $folder): array
    {
        $ids = [];
        $pending = [$folder->id];
        while ($pending !== []) {
            $children = ServerFolder::query()->where('user_id', $folder->user_id)->whereIn('parent_id', $pending)->get(['id'])
                ->map(fn (ServerFolder $child): int => $child->id)->all();
            $children = array_values(array_diff($children, $ids));
            $ids = [...$ids, ...$children];
            $pending = $children;
        }

        return $ids;
    }
}
