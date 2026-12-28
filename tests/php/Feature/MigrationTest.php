<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** The columns every table must have after a first installation. */
const PLASMA_TABLES = [
    'plasma_folders' => ['id', 'user_id', 'parent_id', 'name', 'slug', 'color', 'sort_order', 'created_at', 'updated_at'],
    'plasma_folder_servers' => ['folder_id', 'server_id', 'sort_order'],
    'plasma_announcements' => ['id', 'enabled', 'variation', 'placement', 'type', 'icon', 'title', 'text', 'button_label', 'button_link', 'egg_ids', 'node_ids', 'is_permanent', 'expires_at', 'order'],
    'plasma_links' => ['id', 'parent_id', 'type', 'scope', 'label', 'url', 'icon', 'new_tab', 'enabled', 'permission', 'order', 'badge_text'],
    'plasma_oauth_providers' => ['id', 'provider_key', 'provider_type', 'client_id', 'client_secret', 'enabled', 'order'],
    'plasma_user_oauth_identities' => ['id', 'user_id', 'oauth_provider_id', 'provider_user_id', 'provider_email', 'provider_name', 'provider_avatar'],
    'plasma_trash_entries' => ['id', 'server_id', 'trash_name', 'original_directory', 'original_name', 'trashed_at'],
];

/** @return list<Migration> the table and seed migrations, in the order they run */
function plasmaMigrations(): array
{
    $files = glob(dirname(__DIR__, 3).'/database/migrations/2026_12_18_*.php') ?: [];
    sort($files);

    return array_map(static function (string $file): Migration {
        $migration = require $file;
        assert($migration instanceof Migration);

        return $migration;
    }, $files);
}

/**
 * MySQL commits on every CREATE TABLE, which would break the rolled-back transaction of the tests,
 * so a first installation is replayed on an empty in-memory database.
 */
beforeEach(function (): void {
    $this->connection = DB::getDefaultConnection();
    config(['database.connections.plasma_install' => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => '', 'foreign_key_constraints' => false]]);
    DB::setDefaultConnection('plasma_install');
});

afterEach(function (): void {
    DB::setDefaultConnection($this->connection);
    DB::purge('plasma_install');
});

test('a first installation creates every table, seeds the links and can run again without changes', function (): void {
    foreach (plasmaMigrations() as $migration) {
        $migration->up();
    }

    foreach (PLASMA_TABLES as $table => $columns) {
        expect(Schema::hasColumns($table, $columns))->toBeTrue($table);
    }

    $links = DB::table('plasma_links')->count();
    expect($links)->toBe(21);

    foreach (plasmaMigrations() as $migration) {
        $migration->up();
    }

    expect(DB::table('plasma_links')->count())->toBe($links);
});

test('rolling back removes every table', function (): void {
    $migrations = plasmaMigrations();
    foreach ($migrations as $migration) {
        $migration->up();
    }

    foreach (array_reverse($migrations) as $migration) {
        $migration->down();
    }

    foreach (array_keys(PLASMA_TABLES) as $table) {
        expect(Schema::hasTable($table))->toBeFalse($table);
    }
});

test('an account links one identity per provider, and an identity belongs to one account', function (): void {
    foreach (plasmaMigrations() as $migration) {
        $migration->up();
    }

    $row = ['user_id' => 1, 'oauth_provider_id' => 1, 'provider_user_id' => 'a'];
    DB::table('plasma_user_oauth_identities')->insert($row);

    foreach ([['provider_user_id' => 'b'], ['user_id' => 2]] as $change) {
        expect(fn () => DB::table('plasma_user_oauth_identities')->insert([...$row, ...$change]))
            ->toThrow(Illuminate\Database\UniqueConstraintViolationException::class);
    }
});
