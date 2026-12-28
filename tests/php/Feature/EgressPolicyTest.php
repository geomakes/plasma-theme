<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Http;
use Plasma\Egress\EgressException;
use Plasma\Egress\HostResolver;
use Plasma\Egress\SafeHttpClient;
use Plasma\Tests\Support\StaticHostResolver;

function egressClientResolving(string ...$addresses): SafeHttpClient
{
    app()->instance(HostResolver::class, new StaticHostResolver(['*' => array_values($addresses)]));

    return resolve(SafeHttpClient::class);
}

test('outbound requests to internal addresses are refused before any connection', function (string $address): void {
    Http::fake();

    expect(fn (): array => egressClientResolving($address)->getJson('https://billing.example.com/api'))
        ->toThrow(EgressException::class, 'destination address not allowed');
    Http::assertNothingSent();
})->with([
    'loopback v4' => '127.0.0.1',
    'private 10/8' => '10.1.2.3',
    'private 172.16/12' => '172.20.0.5',
    'private 192.168/16' => '192.168.1.10',
    'cloud metadata' => '169.254.169.254',
    'CGNAT' => '100.64.0.1',
    'unspecified' => '0.0.0.0',
    'loopback v6' => '::1',
    'unique local v6' => 'fd00::1',
    'link-local v6' => 'fe80::1',
    'IPv4-mapped loopback' => '::ffff:127.0.0.1',
    'IPv4-mapped metadata' => '::ffff:169.254.169.254',
    'NAT64 private' => '64:ff9b::a00:1',
]);

test('a host with one internal address among public ones is refused (no partial trust)', function (): void {
    Http::fake();

    expect(fn (): array => egressClientResolving('93.184.215.14', '10.0.0.1')->getJson('https://billing.example.com/api'))
        ->toThrow(EgressException::class);
    Http::assertNothingSent();
});

test('plain http and unresolvable hosts are refused', function (): void {
    Http::fake();

    expect(fn (): array => egressClientResolving('93.184.215.14')->getJson('http://billing.example.com/api'))->toThrow(EgressException::class, 'scheme not allowed')
        ->and(fn (): array => egressClientResolving()->getJson('https://nowhere.example.com/api'))->toThrow(EgressException::class, 'host does not resolve')
        ->and(fn (): array => egressClientResolving('93.184.215.14')->getJson('https://user:pass@billing.example.com/api'))->toThrow(EgressException::class, 'malformed URL');
    Http::assertNothingSent();
});

test('redirects are never followed and fail the request', function (): void {
    Http::fake(['*' => Http::response('', 302, ['Location' => 'http://169.254.169.254/latest/meta-data'])]);

    expect(fn (): array => egressClientResolving('93.184.215.14')->getJson('https://billing.example.com/api'))
        ->toThrow(EgressException::class, 'redirect refused');
    Http::assertSentCount(1);
});

test('responses larger than the cap or not JSON objects are rejected without echoing the body', function (): void {
    Http::fake(['big.example.com/*' => Http::response('{"a":"'.str_repeat('x', SafeHttpClient::MAX_RESPONSE_BYTES).'"}'), 'html.example.com/*' => Http::response('<h1>internal secret page</h1>')]);
    $client = egressClientResolving('93.184.215.14');

    expect(fn (): array => $client->getJson('https://big.example.com/api'))->toThrow(EgressException::class, 'response too large');

    try {
        $client->getJson('https://html.example.com/api');
        $this->fail('A non-JSON body must be rejected.');
    } catch (EgressException $egressException) {
        expect($egressException->getMessage())->not->toContain('internal secret page');
    }
});

test('an allowed request returns the decoded JSON object', function (): void {
    Http::fake(['*' => Http::response(['ok' => true])]);

    expect(egressClientResolving('93.184.215.14')->getJson('https://billing.example.com/api', ['q' => 'x']))->toBe(['ok' => true]);
    Http::assertSent(fn ($request): bool => $request->url() === 'https://billing.example.com/api?q=x');
});
