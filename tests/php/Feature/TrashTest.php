<?php

declare(strict_types=1);

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Plasma\Models\TrashEntry;
use Plasma\PlasmaExtension;
use Plasma\Settings\Setting;
use Plasma\Tests\Support\FakeServerFiles;
use Plasma\Tests\Support\PanelModels;
use Pterodactyl\Contracts\Files\CreatesDirectories;
use Pterodactyl\Contracts\Files\DeletesFiles;
use Pterodactyl\Contracts\Files\ListsDirectories;
use Pterodactyl\Contracts\Files\RenamesFiles;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Extensions\ExtensionRepository;

function fakeFiles(): FakeServerFiles
{
    $files = new FakeServerFiles;
    foreach ([CreatesDirectories::class, DeletesFiles::class, ListsDirectories::class, RenamesFiles::class] as $contract) {
        app()->instance($contract, $files);
    }

    return $files;
}

function trashUrl(Server $server, string $suffix = ''): string
{
    return '/api/client/servers/'.$server->uuid.'/extensions/plasma-theme/trash'.$suffix;
}

test('trashing moves the item into plasma_trash and records when it happened', function (): void {
    $files = fakeFiles()->addDirectory('/world')->addFile('/world/level.dat');
    $owner = PanelModels::user();
    $server = PanelModels::server($owner);

    $this->actingAs($owner)->postJson(trashUrl($server), ['directory' => '/world', 'files' => ['level.dat']])->assertNoContent();

    expect($files->entries)->toHaveKey('/plasma_trash/level.dat')->not->toHaveKey('/world/level.dat');
    $entry = TrashEntry::query()->where('server_id', $server->id)->sole();
    expect($entry->original_directory)->toBe('/world')->and($entry->original_name)->toBe('level.dat')
        ->and($entry->trashed_at->diffInSeconds(CarbonImmutable::now()))->toBeLessThan(60);
});

test('path traversal and unsafe names are rejected before any file operation', function (array $payload): void {
    $files = fakeFiles()->addFile('/a.txt');
    $owner = PanelModels::user();
    $server = PanelModels::server($owner);

    $this->actingAs($owner)->postJson(trashUrl($server), $payload)->assertUnprocessable();
    expect($files->renames)->toBe([]);
})->with([
    'parent segment' => [['directory' => '/world/../../etc', 'files' => ['a.txt']]],
    'name with slash' => [['directory' => '/', 'files' => ['../a.txt']]],
    'dot dot name' => [['directory' => '/', 'files' => ['..']]],
    'backslash' => [['directory' => '/', 'files' => ['a\\b']]],
    'control character' => [['directory' => '/', 'files' => ["a\nb"]]],
    'too many files' => [['directory' => '/', 'files' => array_map(fn (int $i): string => 'f'.$i, range(1, 101))]],
    'inside trash' => [['directory' => '/plasma_trash', 'files' => ['a.txt']]],
]);

test('symbolic links are refused', function (): void {
    $files = fakeFiles()->addFile('/link', symlink: true);
    $owner = PanelModels::user();
    $server = PanelModels::server($owner);

    $this->actingAs($owner)->postJson(trashUrl($server), ['files' => ['link']])->assertUnprocessable();
    expect($files->renames)->toBe([]);
});

test('name collisions get a numbered name instead of overwriting', function (): void {
    $files = fakeFiles()->addDirectory('/plasma_trash')->addFile('/plasma_trash/a.txt')->addFile('/a.txt');
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->forServer($server = PanelModels::server($owner = PanelModels::user()))->set('trash_directory_adopted', true);

    $this->actingAs($owner)->postJson(trashUrl($server), ['files' => ['a.txt']])->assertNoContent();

    expect($files->entries)->toHaveKeys(['/plasma_trash/a.txt', '/plasma_trash/a.txt (2)']);
    expect(TrashEntry::query()->where('server_id', $server->id)->sole()->trash_name)->toBe('a.txt (2)');
});

test('a pre-existing plasma_trash folder that Plasma did not create is not adopted unless empty', function (): void {
    $files = fakeFiles()->addDirectory('/plasma_trash')->addFile('/plasma_trash/precious.db')->addFile('/a.txt');
    $owner = PanelModels::user();
    $server = PanelModels::server($owner);

    $this->actingAs($owner)->postJson(trashUrl($server), ['files' => ['a.txt']])->assertConflict();
    expect($files->renames)->toBe([])->and($files->deletes)->toBe([]);
});

test('the trash needs both file.update and file.delete, and can be turned off', function (): void {
    fakeFiles()->addFile('/a.txt');
    $server = PanelModels::server();

    $this->actingAs(PanelModels::subuser($server, ['file.update']))->postJson(trashUrl($server), ['files' => ['a.txt']])->assertForbidden();
    $this->actingAs(PanelModels::subuser($server, ['file.delete']))->postJson(trashUrl($server, '/restore'), ['files' => ['a.txt']])->assertForbidden();

    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->set(Setting::TrashEnabled->value, false);
    $this->actingAs(PanelModels::subuser($server, ['file.update', 'file.delete']))->postJson(trashUrl($server), ['files' => ['a.txt']])->assertUnprocessable();
});

test('users without access to the server get 404', function (): void {
    fakeFiles()->addFile('/a.txt');
    $server = PanelModels::server();

    $this->actingAs(PanelModels::user())->postJson(trashUrl($server), ['files' => ['a.txt']])->assertNotFound();
});

test('purging uses the recorded trash time, never file modification times, and never deletes unrecorded items', function (): void {
    $files = fakeFiles()->addDirectory('/plasma_trash')
        ->addFile('/plasma_trash/old-but-just-trashed.log', modified: '2001-01-01T00:00:00Z')
        ->addFile('/plasma_trash/expired.log', modified: '2030-01-01T00:00:00Z')
        ->addFile('/plasma_trash/put-there-by-sftp.log', modified: '2001-01-01T00:00:00Z');
    $server = PanelModels::server();
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->set(Setting::TrashAutoDeleteHours->value, 24);
    TrashEntry::query()->create(['server_id' => $server->id, 'trash_name' => 'old-but-just-trashed.log', 'original_directory' => '/', 'original_name' => 'old-but-just-trashed.log', 'trashed_at' => CarbonImmutable::now()->subMinute()]);
    TrashEntry::query()->create(['server_id' => $server->id, 'trash_name' => 'expired.log', 'original_directory' => '/', 'original_name' => 'expired.log', 'trashed_at' => CarbonImmutable::now()->subHours(25)]);

    $this->artisan(PlasmaExtension::ID.':purge-trash')->assertSuccessful();

    expect($files->entries)->toHaveKeys(['/plasma_trash/old-but-just-trashed.log', '/plasma_trash/put-there-by-sftp.log'])
        ->not->toHaveKey('/plasma_trash/expired.log');
    expect(TrashEntry::query()->where('server_id', $server->id)->pluck('trash_name')->all())->toBe(['old-but-just-trashed.log']);
});

test('restore puts the item back where it came from and refuses to overwrite', function (): void {
    $files = fakeFiles()->addDirectory('/plasma_trash')->addFile('/plasma_trash/a.txt')->addFile('/plasma_trash/b.txt')->addFile('/b.txt');
    $owner = PanelModels::user();
    $server = PanelModels::server($owner);
    foreach (['a.txt', 'b.txt'] as $name) {
        TrashEntry::query()->create(['server_id' => $server->id, 'trash_name' => $name, 'original_directory' => '/gone/deeper', 'original_name' => $name, 'trashed_at' => CarbonImmutable::now()]);
    }

    $this->actingAs($owner)->postJson(trashUrl($server, '/restore'), ['files' => ['a.txt']])->assertNoContent();
    expect($files->entries)->toHaveKey('/gone/deeper/a.txt')->not->toHaveKey('/plasma_trash/a.txt');

    $files->addFile('/gone/deeper/b.txt');
    $this->actingAs($owner)->postJson(trashUrl($server, '/restore'), ['files' => ['b.txt']])->assertUnprocessable();
    expect($files->entries)->toHaveKey('/plasma_trash/b.txt');
});

test('only items Plasma recorded can be restored', function (): void {
    $files = fakeFiles()->addDirectory('/plasma_trash')->addFile('/plasma_trash/unknown.txt');
    $owner = PanelModels::user();
    $server = PanelModels::server($owner);

    $this->actingAs($owner)->postJson(trashUrl($server, '/restore'), ['files' => ['unknown.txt']])->assertUnprocessable();
    expect($files->renames)->toBe([]);
});

test('trash operations on one server are serialised by a lock', function (): void {
    $files = fakeFiles()->addFile('/a.txt');
    $owner = PanelModels::user();
    $server = PanelModels::server($owner);
    $held = Cache::lock(PlasmaExtension::KEY_PREFIX.':trash:'.$server->id, 60);
    expect($held->get())->toBeTrue();

    $started = microtime(true);
    $this->actingAs($owner)->postJson(trashUrl($server), ['files' => ['a.txt']])->assertConflict();

    expect($files->renames)->toBe([])->and(microtime(true) - $started)->toBeGreaterThan(10);
    $held->release();
});

test('one unreachable node is reported and does not stop the purge of the other servers', function (): void {
    $files = fakeFiles()->addDirectory('/plasma_trash')->addFile('/plasma_trash/old.log');
    [$broken, $healthy] = [PanelModels::server(), PanelModels::server()];
    foreach ([$broken, $healthy] as $server) {
        TrashEntry::query()->create(['server_id' => $server->id, 'trash_name' => 'old.log', 'original_directory' => '/', 'original_name' => 'old.log', 'trashed_at' => CarbonImmutable::now()->subYear()]);
    }

    $files->unreachable = $broken->id;
    $this->artisan(PlasmaExtension::ID.':purge-trash')
        ->expectsOutputToContain(sprintf('Server %d: purge failed', $broken->id))
        ->expectsOutputToContain(sprintf('Server %d: deleted 1 trashed item(s).', $healthy->id))
        ->assertFailed();

    expect(TrashEntry::query()->pluck('server_id')->all())->toBe([$broken->id]);
});

test('a folder or file of the user named plasma_trash is never taken over', function (array $directories, array $existing): void {
    $files = fakeFiles()->addFile('/a.txt');
    array_map($files->addDirectory(...), $directories);
    array_map(fn (string $path): FakeServerFiles => $files->addFile($path), $existing);
    $owner = PanelModels::user();

    $this->actingAs($owner)->postJson(trashUrl(PanelModels::server($owner)), ['files' => ['a.txt']])->assertConflict();
    expect($files->renames)->toBe([]);
})->with([
    'file' => [[], ['/plasma_trash']],
    'used folder' => [['/plasma_trash'], ['/plasma_trash/mine.txt']],
]);

test('an empty plasma_trash folder is adopted, and restoring through a file is refused', function (): void {
    $files = fakeFiles()->addDirectory('/plasma_trash')->addDirectory('/world')->addFile('/world/a.txt');
    $owner = PanelModels::user();
    $server = PanelModels::server($owner);
    $this->actingAs($owner)->postJson(trashUrl($server), ['directory' => '/world', 'files' => ['a.txt']])->assertNoContent();

    unset($files->entries['/world']);
    $files->addFile('/world');
    $this->actingAs($owner)->postJson(trashUrl($server, '/restore'), ['files' => ['a.txt']])->assertUnprocessable();
    expect($files->entries)->toHaveKey('/plasma_trash/a.txt');
});

test('trashing from a folder that does not exist changes nothing', function (): void {
    $files = fakeFiles();
    $owner = PanelModels::user();

    $this->actingAs($owner)->postJson(trashUrl(PanelModels::server($owner)), ['directory' => '/missing', 'files' => ['a.txt']])->assertUnprocessable();
    expect($files->renames)->toBe([]);
});
