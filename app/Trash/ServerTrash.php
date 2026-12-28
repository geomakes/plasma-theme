<?php

declare(strict_types=1);

namespace Plasma\Trash;

use Carbon\CarbonImmutable;
use Illuminate\Contracts\Cache\LockProvider;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Contracts\Cache\Repository as Cache;
use Plasma\Models\TrashEntry;
use Plasma\PlasmaExtension;
use Plasma\Settings\PlasmaSettings;
use Plasma\Settings\Setting;
use Pterodactyl\Contracts\Files\CreatesDirectories;
use Pterodactyl\Contracts\Files\DeletesFiles;
use Pterodactyl\Contracts\Files\ListsDirectories;
use Pterodactyl\Contracts\Files\RenamesFiles;
use Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Extensions\ExtensionRepository;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;

/**
 * Moves files into a server's `plasma_trash` folder and back, and purges what has been
 * there longer than the retention.
 *
 * - Every mutation of one server's trash runs under a lock, so concurrent requests cannot
 *   interleave their listing, renames and records.
 * - Each trashed item is a database row with the time it was trashed; purging uses that
 *   time only. Items without a row (put there over SFTP, or a pre-existing folder) are
 *   never deleted.
 * - Symbolic links are refused (Wings' handling of renaming or deleting them is not
 *   verified), and a `plasma_trash` folder Plasma did not create is only adopted when empty.
 */
final readonly class ServerTrash
{
    public const int MAX_FILES = 100;

    private const string ADOPTED_KEY = 'trash_directory_adopted';

    private const int LOCK_SECONDS = 60;

    private const int LOCK_WAIT_SECONDS = 15;

    public function __construct(
        private CreatesDirectories $directories,
        private RenamesFiles $renames,
        private DeletesFiles $deletes,
        private ListsDirectories $lists,
        private Cache $cache,
        private PlasmaSettings $settings,
        private ExtensionRepository $extensions,
    ) {}

    /** @param list<string> $names */
    public function trash(Server $server, string $directory, array $names): void
    {
        throw_if(TrashPath::isInsideTrash($directory), UnprocessableEntityHttpException::class, 'These items are already in the trash.');

        throw_if($directory === '/' && in_array(TrashPath::DIRECTORY, $names, true), UnprocessableEntityHttpException::class, 'The trash folder cannot be moved into itself.');

        $this->locked($server, function () use ($server, $directory, $names): void {
            $this->ensureTrashDirectory($server);
            $this->purgeExpiredUnlocked($server);

            $source = $this->entries($server, $directory) ?? throw new UnprocessableEntityHttpException('That folder does not exist.');
            foreach ($names as $name) {
                $entry = $source[$name] ?? throw new UnprocessableEntityHttpException(sprintf('"%s" does not exist in that folder.', $name));
                throw_if(($entry['symlink'] ?? false) === true, UnprocessableEntityHttpException::class, 'Symbolic links cannot be moved to the trash; delete them instead.');
            }

            $taken = array_fill_keys(array_keys($this->entries($server, '/'.TrashPath::DIRECTORY) ?? []), true);
            foreach ($this->recordedNames($server) as $recorded) {
                $taken[$recorded] = true;
            }

            $moves = [];
            $rows = [];
            $now = CarbonImmutable::now();
            foreach ($names as $name) {
                $destination = TrashPath::available($taken, $name);
                $taken[$destination] = true;
                $moves[] = ['from' => TrashPath::join($directory, $name), 'to' => TrashPath::DIRECTORY.'/'.$destination];
                $rows[] = [
                    'server_id' => $server->id,
                    'trash_name' => $destination,
                    'original_directory' => $directory,
                    'original_name' => $name,
                    'trashed_at' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            $this->renames->rename($server, '/', $moves);
            TrashEntry::query()->insert($rows);
        });
    }

    /** @param list<string> $trashNames */
    public function restore(Server $server, array $trashNames): void
    {
        $this->locked($server, function () use ($server, $trashNames): void {
            $records = TrashEntry::query()->where('server_id', $server->id)->whereIn('trash_name', $trashNames)->get()->keyBy('trash_name');
            $inTrash = $this->entries($server, '/'.TrashPath::DIRECTORY) ?? [];

            $moves = [];
            $restoring = [];
            foreach ($trashNames as $name) {
                $record = $records->get($name);
                $entry = $inTrash[$name] ?? null;
                if (! $record instanceof TrashEntry || $entry === null) {
                    throw new UnprocessableEntityHttpException(sprintf('"%s" is not an item Plasma can restore.', $name));
                }

                throw_if(($entry['symlink'] ?? false) === true, UnprocessableEntityHttpException::class, 'Symbolic links cannot be restored.');

                $directory = TrashPath::isInsideTrash($record->original_directory) ? '/' : TrashPath::directory($record->original_directory);
                $this->ensureDirectory($server, $directory);
                $target = TrashPath::join($directory, $record->original_name);
                if (isset($restoring[$target]) || isset(($this->entries($server, $directory) ?? [])[$record->original_name])) {
                    throw new UnprocessableEntityHttpException(sprintf('"%s" already exists in that folder, so it could not be restored.', $record->original_name));
                }

                $restoring[$target] = true;
                $moves[] = ['from' => TrashPath::DIRECTORY.'/'.$name, 'to' => $target];
            }

            $this->renames->rename($server, '/', $moves);
            TrashEntry::query()->where('server_id', $server->id)->whereIn('trash_name', $trashNames)->delete();
        });
    }

    /** Deletes recorded items trashed longer ago than the retention; returns how many. */
    public function purgeExpired(Server $server): int
    {
        return $this->locked($server, fn (): int => $this->purgeExpiredUnlocked($server));
    }

    private function purgeExpiredUnlocked(Server $server): int
    {
        $cutoff = CarbonImmutable::now()->subHours(max(1, $this->settings->int(Setting::TrashAutoDeleteHours)));
        $expired = $this->recordedNames($server, $cutoff);
        if ($expired === []) {
            return 0;
        }

        $inTrash = $this->entries($server, '/'.TrashPath::DIRECTORY) ?? [];
        $deletable = array_values(array_filter($expired, fn (string $name): bool => isset($inTrash[$name]) && ($inTrash[$name]['symlink'] ?? false) !== true));
        if ($deletable !== []) {
            $this->deletes->delete($server, '/'.TrashPath::DIRECTORY, $deletable);
        }

        // Rows of items that vanished or were replaced by a link are dropped as well.
        TrashEntry::query()->where('server_id', $server->id)->whereIn('trash_name', $expired)->delete();

        return count($deletable);
    }

    /** @return list<string> trash names recorded for the server, optionally only those trashed up to $until */
    private function recordedNames(Server $server, ?CarbonImmutable $until = null): array
    {
        return array_values(TrashEntry::query()
            ->where('server_id', $server->id)
            ->when($until instanceof CarbonImmutable, fn ($query) => $query->where('trashed_at', '<=', $until))
            ->get(['trash_name'])
            ->map(fn (TrashEntry $entry): string => $entry->trash_name)
            ->all());
    }

    private function ensureTrashDirectory(Server $server): void
    {
        $settings = $this->extensions->settings(PlasmaExtension::ID)->forServer($server);
        $root = $this->entries($server, '/') ?? [];
        $existing = $root[TrashPath::DIRECTORY] ?? null;

        if ($existing === null) {
            $this->directories->create($server, TrashPath::DIRECTORY, '/');
            $settings->set(self::ADOPTED_KEY, true);

            return;
        }

        throw_if(($existing['symlink'] ?? false) === true || ($existing['file'] ?? true) === true, ConflictHttpException::class, 'A file or link named plasma_trash is in the way; rename it to use the trash.');

        if ($settings->get(self::ADOPTED_KEY) === true) {
            return;
        }

        throw_if(($this->entries($server, '/'.TrashPath::DIRECTORY) ?? []) !== [], ConflictHttpException::class, 'A folder named plasma_trash already exists; rename it to use the trash.');

        $settings->set(self::ADOPTED_KEY, true);
    }

    /** Creates the missing folders of a path, refusing to walk through files or links. */
    private function ensureDirectory(Server $server, string $directory): void
    {
        $current = '/';
        foreach ($directory === '/' ? [] : explode('/', mb_ltrim($directory, '/')) as $segment) {
            $entry = ($this->entries($server, $current) ?? [])[$segment] ?? null;
            if ($entry === null) {
                $this->directories->create($server, $segment, $current);
            } elseif (($entry['symlink'] ?? false) === true || ($entry['file'] ?? true) === true) {
                throw new UnprocessableEntityHttpException('The original folder is now a file or link, so the item could not be restored.');
            }

            $current = $current === '/' ? '/'.$segment : $current.'/'.$segment;
        }
    }

    /**
     * The directory listing keyed by name, or null when the directory does not exist.
     *
     * @return array<string, DaemonFileObject>|null
     */
    private function entries(Server $server, string $directory): ?array
    {
        try {
            $listing = $this->lists->list($server, $directory);
        } catch (DaemonConnectionException $daemonConnectionException) {
            if ($daemonConnectionException->getStatusCode() === Response::HTTP_NOT_FOUND) {
                return null;
            }

            throw $daemonConnectionException;
        }

        $entries = [];
        foreach ($listing as $entry) {
            if (isset($entry['name']) && $entry['name'] !== '') {
                $entries[$entry['name']] = $entry;
            }
        }

        return $entries;
    }

    /**
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     */
    private function locked(Server $server, callable $callback): mixed
    {
        $lock = $this->cache->getStore();
        throw_unless($lock instanceof LockProvider, HttpException::class, Response::HTTP_SERVICE_UNAVAILABLE, 'The cache store cannot lock the trash.');

        try {
            return $lock->lock(PlasmaExtension::KEY_PREFIX.':trash:'.$server->id, self::LOCK_SECONDS)
                ->block(self::LOCK_WAIT_SECONDS, $callback);
        } catch (LockTimeoutException) {
            throw new HttpException(Response::HTTP_CONFLICT, 'Another trash operation on this server is still running; try again.');
        }
    }
}
