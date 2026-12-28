<?php

declare(strict_types=1);

use Composer\Autoload\ClassLoader;

/*
 * The panel's composer autoloader plus a separate loader for Plasma's PSR-4 roots. It must be
 * a loader of its own: the panel refuses to load an extension whose namespace its own composer
 * loader already maps ("overlaps ... which the panel already autoloads"). Pest loads Pest.php
 * before the PHPUnit bootstrap, so both require this file.
 */
require_once __DIR__.'/../../../../vendor/autoload.php';

$plasmaLoader = new ClassLoader;
$plasmaLoader->addPsr4('Plasma\\', __DIR__.'/../../app');
$plasmaLoader->addPsr4('Plasma\\Tests\\', __DIR__);
$plasmaLoader->register();
