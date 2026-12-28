<?php

declare(strict_types=1);

namespace Plasma\Tests;

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Foundation\Testing\TestCase as LaravelTestCase;
use Override;
use Plasma\Egress\HostResolver;
use Plasma\Tests\Support\StaticHostResolver;

/**
 * A fresh panel application per test, against the `testing` database prepared by
 * feature-bootstrap.php. Every test runs inside a rolled-back transaction, and host
 * names resolve to a public documentation-free address unless a test says otherwise.
 */
abstract class TestCase extends LaravelTestCase
{
    use DatabaseTransactions;

    #[Override]
    public function createApplication(): Application
    {
        /** @var Application $app */
        $app = require __DIR__.'/../../../../bootstrap/app.php';
        $app->make(Kernel::class)->bootstrap();
        $app->instance(HostResolver::class, new StaticHostResolver(['*' => ['93.184.215.14']]));

        return $app;
    }
}
