<?php

declare(strict_types=1);

use Illuminate\Support\Sleep;
use Plasma\Egress\EgressException;
use Plasma\Egress\EgressPolicy;
use Plasma\Egress\HostResolver;
use Plasma\Egress\SafeHttpClient;
use Plasma\Tests\Support\LoopbackTestPolicy;
use Plasma\Tests\Support\StaticHostResolver;

/*
 * Real connections (no Http::fake) to a PHP built-in server on 127.0.0.1, reached through a
 * made-up host name that only the injected resolver knows: a successful request proves the
 * connection is pinned to the checked address (CURLOPT_RESOLVE), not resolved again by curl.
 */

function startEgressServer(): int
{
    /** @var int|null $runningPort */
    static $runningPort = null;
    if ($runningPort !== null) {
        return $runningPort;
    }

    $port = random_int(20000, 40000);
    $process = proc_open(['php', '-S', '127.0.0.1:'.$port, __DIR__.'/../Fixtures/egress-server.php'], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
    throw_unless(is_resource($process), RuntimeException::class, 'Could not start the test server.');

    for ($attempt = 0; $attempt < 50; $attempt++) {
        $socket = @fsockopen('127.0.0.1', $port, $code, $message, 0.1);
        if (is_resource($socket)) {
            fclose($socket);
            break;
        }

        Sleep::usleep(100_000);
    }

    $runningPort = $port;
    register_shutdown_function(static function () use ($process): void {
        proc_terminate($process);
    });

    return $port;
}

function loopbackClient(): SafeHttpClient
{
    app()->instance(EgressPolicy::class, new LoopbackTestPolicy);
    app()->instance(HostResolver::class, new StaticHostResolver(['billing.plasma.invalid' => ['127.0.0.1']]));

    return resolve(SafeHttpClient::class);
}

test('the connection goes to the checked address although the host name has no DNS record', function (): void {
    $port = startEgressServer();

    expect(loopbackClient()->getJson('http://billing.plasma.invalid:'.$port.'/json'))->toBe(['host' => 'billing.plasma.invalid:'.$port]);
});

test('a real redirect is returned as an error and not followed', function (): void {
    $port = startEgressServer();

    expect(fn (): array => loopbackClient()->getJson('http://billing.plasma.invalid:'.$port.'/redirect'))->toThrow(EgressException::class, 'redirect refused');
});

test('a streamed body over the cap is aborted', function (): void {
    $port = startEgressServer();

    expect(fn (): array => loopbackClient()->getJson('http://billing.plasma.invalid:'.$port.'/big'))->toThrow(EgressException::class);
});

test('a slow upstream hits the total timeout', function (): void {
    $port = startEgressServer();
    $started = microtime(true);

    expect(fn (): array => loopbackClient()->getJson('http://billing.plasma.invalid:'.$port.'/slow'))->toThrow(EgressException::class)
        ->and(microtime(true) - $started)->toBeLessThan(SafeHttpClient::TIMEOUT_SECONDS + 2);
});
