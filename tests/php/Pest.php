<?php

declare(strict_types=1);

use Plasma\Tests\TestCase;

require_once __DIR__.'/autoload.php';

pest()->extend(TestCase::class)->in('Feature');
