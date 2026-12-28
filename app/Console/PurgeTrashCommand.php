<?php

declare(strict_types=1);

namespace Plasma\Console;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Command;
use Plasma\Models\TrashEntry;
use Plasma\PlasmaExtension;
use Plasma\Trash\ServerTrash;
use Pterodactyl\Models\Server;
use Symfony\Component\Console\Attribute\AsCommand;
use Throwable;

/** Scheduled hourly by the provider; trash operations also purge lazily. */
#[AsCommand(name: PlasmaExtension::ID.':purge-trash', description: 'Delete trashed files older than the Plasma trash retention.')]
#[Description('Delete trashed files older than the Plasma trash retention.')]
final class PurgeTrashCommand extends Command
{
    /** @var string */
    protected $signature = PlasmaExtension::ID.':purge-trash';

    public function handle(ServerTrash $trash): int
    {
        $failures = 0;
        $serverIds = TrashEntry::query()->distinct()->pluck('server_id');

        foreach (Server::query()->whereKey($serverIds)->get() as $server) {
            try {
                $deleted = $trash->purgeExpired($server);
                if ($deleted > 0) {
                    $this->line(sprintf('Server %d: deleted %d trashed item(s).', $server->id, $deleted));
                }
            } catch (Throwable $exception) {
                // One unreachable node must not stop the purge of every other server.
                $failures++;
                report($exception);
                $this->warn(sprintf('Server %d: purge failed (%s).', $server->id, $exception::class));
            }
        }

        return $failures === 0 ? self::SUCCESS : self::FAILURE;
    }
}
