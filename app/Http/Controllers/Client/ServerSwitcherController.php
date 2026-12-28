<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Client;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\PlasmaExtension;
use Pterodactyl\Contracts\Servers\ReadsServerState;
use Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class ServerSwitcherController
{
    private const int CACHE_SECONDS = 15;

    /** Upper bound of servers read from Wings per refresh, to keep one request cheap. */
    private const int MAX_SERVERS = 100;

    public function __construct(private ReadsServerState $state) {}

    #[Endpoint('List servers for the switcher', 'Servers the user owns or is a subuser of, with their power state (null when unknown). Cached 15 s per user.')]
    #[Response(['data' => [['identifier' => '0b6c1d2e', 'uuid' => '0b6c1d2e-3f40-4a5b-9c6d-7e8f90a1b2c3', 'name' => 'Survival', 'status' => 'running']]])]
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user instanceof User, JsonResponse::HTTP_UNAUTHORIZED);

        $servers = Cache::remember(PlasmaExtension::KEY_PREFIX.':switcher:'.$user->id, self::CACHE_SECONDS, fn (): array => $user->accessibleServers()
            ->orderBy('servers.name')
            ->limit(self::MAX_SERVERS)
            ->get()
            ->map(fn (Server $server): array => [
                'identifier' => $server->uuidShort,
                'uuid' => $server->uuid,
                'name' => $server->name,
                'status' => $this->status($server),
            ])
            ->values()
            ->all());

        return new JsonResponse(['data' => $servers]);
    }

    private function status(Server $server): ?string
    {
        try {
            $state = $this->state->read($server)->state;
        } catch (DaemonConnectionException) {
            return null;
        }

        return $state === 'stopped' ? 'offline' : $state;
    }
}
