<?php

declare(strict_types=1);

use Illuminate\Contracts\Console\Kernel;

/**
 * Bootstrap for the extension's unit tests: composer's autoloader, the extension's PSR-4 map and
 * the Panel application (for facades such as the Validator that domain classes use when they
 * report validation errors). The tests here never write to the database.
 *
 *   vendor/bin/pest --bootstrap extensions/plasma-theme/tests/php/bootstrap.php \
 *       --test-directory=extensions/plasma-theme/tests/php/Unit \
 *       extensions/plasma-theme/tests/php/Unit
 */
$loader = require __DIR__.'/../../../../vendor/autoload.php';
$loader->addPsr4('Plasma\\', __DIR__.'/../../app');

// The application bootstraps, but nothing is migrated or seeded by this bootstrap.
$app = require __DIR__.'/../../../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
