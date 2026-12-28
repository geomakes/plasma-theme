<?php

declare(strict_types=1);

namespace Plasma\Tests\Support;

use GuzzleHttp\Psr7\Response as PsrResponse;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Override;
use Pterodactyl\Contracts\Files\CreatesDirectories;
use Pterodactyl\Contracts\Files\DeletesFiles;
use Pterodactyl\Contracts\Files\ListsDirectories;
use Pterodactyl\Contracts\Files\RenamesFiles;
use Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException;
use Pterodactyl\Models\Server;

/**
 * An in-memory server volume standing in for Wings: absolute paths => entry flags. It records
 * every rename and delete so tests can assert what would have reached the daemon.
 */
final class FakeServerFiles implements CreatesDirectories, DeletesFiles, ListsDirectories, RenamesFiles
{
    /** @var array<string, array{file: bool, symlink: bool, modified: string}> */
    public array $entries = [];

    /** @var list<array{root: string|null, files: array<mixed>}> */
    public array $renames = [];

    /** @var list<array{root: string|null, files: array<mixed>}> */
    public array $deletes = [];

    /** Id of a server whose node does not answer. */
    public ?int $unreachable = null;

    public function addDirectory(string $path): self
    {
        $this->entries[$path] = ['file' => false, 'symlink' => false, 'modified' => '2020-01-01T00:00:00Z'];

        return $this;
    }

    public function addFile(string $path, bool $symlink = false, string $modified = '2020-01-01T00:00:00Z'): self
    {
        $this->entries[$path] = ['file' => true, 'symlink' => $symlink, 'modified' => $modified];

        return $this;
    }

    #[Override]
    public function create(Server $server, string $name, string $root): void
    {
        $this->addDirectory(mb_rtrim($root, '/').'/'.$name);
    }

    #[Override]
    public function delete(Server $server, ?string $root, array $files): void
    {
        $this->deletes[] = ['root' => $root, 'files' => $files];
        foreach ($files as $name) {
            $path = mb_rtrim($root ?? '/', '/').'/'.(is_string($name) ? $name : '');
            foreach (array_keys($this->entries) as $entry) {
                if ($entry === $path || str_starts_with($entry, $path.'/')) {
                    unset($this->entries[$entry]);
                }
            }
        }
    }

    #[Override]
    public function list(Server $server, string $directory = '/'): array
    {
        throw_if($server->id === $this->unreachable, DaemonConnectionException::class, new ConnectionException('unreachable'));

        $directory = $directory === '/' ? '' : mb_rtrim($directory, '/');
        throw_if($directory !== '' && ! isset($this->entries[$directory]), DaemonConnectionException::class, new RequestException(new Response(new PsrResponse(404))));

        $listing = [];
        foreach ($this->entries as $path => $flags) {
            if (dirname($path) === ($directory === '' ? '/' : $directory)) {
                $listing[] = ['name' => basename($path), ...$flags];
            }
        }

        return $listing;
    }

    #[Override]
    public function rename(Server $server, ?string $root, array $files): void
    {
        $this->renames[] = ['root' => $root, 'files' => $files];
        foreach ($files as $move) {
            if (! is_array($move) || ! is_string($move['from'] ?? null) || ! is_string($move['to'] ?? null)) {
                continue;
            }

            $from = '/'.mb_ltrim($move['from'], '/');
            $to = '/'.mb_ltrim($move['to'], '/');
            foreach ($this->entries as $path => $flags) {
                if ($path === $from || str_starts_with($path, $from.'/')) {
                    unset($this->entries[$path]);
                    $this->entries[$to.mb_substr($path, mb_strlen($from))] = $flags;
                }
            }
        }
    }
}
