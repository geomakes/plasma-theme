<?php

declare(strict_types=1);

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Plasma\PlasmaExtension;

/*
 * Bootstrap of the Plasma test suites (tests/php/phpunit.xml). It refuses to run unless the
 * connection points at a database whose name contains "test", rebuilds that database with
 * the panel's migrations, records plasma-theme as enabled and runs the extension's own
 * migrations. Assets are not published and Wings is never contacted.
 */
require_once __DIR__.'/autoload.php';

$app = require __DIR__.'/../../../../bootstrap/app.php';
$kernel = $app->make(Kernel::class);
$kernel->bootstrap();

$database = config('database.connections.'.config('database.default').'.database');
if (! is_string($database) || ! str_contains($database, 'test')) {
    fwrite(STDERR, 'Refusing to run: the database connection does not point at a testing database.'.PHP_EOL);
    exit(1);
}

if (! env('PLASMA_SKIP_MIGRATIONS')) {
    $kernel->call('migrate:fresh', ['--force' => true]);
    DB::table('extensions')->insert([
        'identifier' => PlasmaExtension::ID,
        'version' => '1.0.0',
        'enabled' => true,
        'created_at' => now(),
        'updated_at' => now(),
    ]);
    $kernel->call('migrate', ['--force' => true, '--realpath' => true, '--path' => realpath(__DIR__.'/../../database/migrations')]);
}

if (! Schema::hasTable('plasma_links')) {
    fwrite(STDERR, 'The Plasma migrations did not run on the testing database.'.PHP_EOL);
    exit(1);
}

restore_error_handler();
restore_exception_handler();
