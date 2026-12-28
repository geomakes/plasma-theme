<?php

declare(strict_types=1);

namespace Plasma\Tests\Support;

use Pterodactyl\Models\Allocation;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Location;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\Subuser;
use Pterodactyl\Models\User;

/** Panel records built with the panel's own model factories. */
final class PanelModels
{
    public static function user(bool $admin = false): User
    {
        return User::factory()->create(['root_admin' => $admin]);
    }

    public static function egg(string $name = 'Test egg'): Egg
    {
        return Egg::factory()->create(['name' => $name]);
    }

    /** @param array<string, mixed> $attributes */
    public static function server(?User $owner = null, array $attributes = []): Server
    {
        $owner ??= self::user();
        $location = Location::factory()->create();
        $node = Node::factory()->create(['location_id' => $location->id]);
        $allocation = Allocation::factory()->create(['node_id' => $node->id]);

        $server = Server::factory()->create([
            'owner_id' => $owner->id,
            'node_id' => $node->id,
            'allocation_id' => $allocation->id,
            'egg_id' => self::egg()->id,
            ...$attributes,
        ]);
        Allocation::query()->whereKey($allocation->id)->update(['server_id' => $server->id]);

        return $server->refresh();
    }

    /** @param list<string> $permissions */
    public static function subuser(Server $server, array $permissions): User
    {
        $user = self::user();
        Subuser::factory()->create(['user_id' => $user->id, 'server_id' => $server->id, 'permissions' => $permissions]);

        return $user;
    }
}
