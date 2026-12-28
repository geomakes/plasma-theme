<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Plasma\Navigation\DefaultNavigation;

// Enabling runs migrations before the panel registers the extension's autoloader,
// so the defaults class is loaded by path. It depends only on the query builder.
if (! class_exists(DefaultNavigation::class, false)) {
    require_once dirname(__DIR__, 2).'/app/Navigation/DefaultNavigation.php';
}

return new class extends Migration
{
    public function up(): void
    {
        DefaultNavigation::seedIfEmpty();
    }

    public function down(): void
    {
        // Seeded rows go with the table dropped by the links migration.
    }
};
