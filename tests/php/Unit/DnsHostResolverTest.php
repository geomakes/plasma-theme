<?php

declare(strict_types=1);

use Plasma\Egress\DnsHostResolver;

test('an address is its own answer, without asking DNS', function (string $host, string $address): void {
    expect((new DnsHostResolver)->resolve($host))->toBe([$address]);
})->with([
    ['127.0.0.1', '127.0.0.1'],
    ['[::1]', '::1'],
    ['2606:4700:4700::1111', '2606:4700:4700::1111'],
]);

test('a name that cannot exist resolves to nothing', function (): void {
    // RFC 2606 reserves .invalid, so no resolver may answer it.
    expect((new DnsHostResolver)->resolve('plasma.invalid'))->toBe([]);
});
