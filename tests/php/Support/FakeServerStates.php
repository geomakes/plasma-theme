<?php

declare(strict_types=1);

namespace Plasma\Tests\Support;

use Illuminate\Http\Client\ConnectionException;
use Override;
use Pterodactyl\Contracts\Servers\ReadsServerState;
use Pterodactyl\Data\ServerState;
use Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException;
use Pterodactyl\Models\Server;

/** Wings answering with fixed power states; a server without one is on an unreachable node. */
final class FakeServerStates implements ReadsServerState
{
    /** @var list<string> uuids in the order they were read */
    public array $reads = [];

    /** @param array<string, string> $states power state by server uuid */
    public function __construct(private readonly array $states) {}

    #[Override]
    public function read(Server $server): ServerState
    {
        $this->reads[] = $server->uuid;
        $state = $this->states[$server->uuid] ?? null;
        throw_if($state === null, DaemonConnectionException::class, new ConnectionException('unreachable'));

        return new ServerState($state, false, 0, 0, 0, 0, 0, 0);
    }
}
