<?php

declare(strict_types=1);

use Plasma\Egress\IpAddressClassifier;
use Plasma\Egress\PublicHttpsPolicy;

test('accepts public unicast addresses', function (string $ip): void {
    expect(IpAddressClassifier::isPublic($ip))->toBeTrue();
})->with(['8.8.8.8', '1.1.1.1', '93.184.216.34', '2606:4700:4700::1111', '2001:4860:4860::8888']);

test('refuses private, loopback, metadata, reserved and IPv6-embedded IPv4 forms', function (string $ip): void {
    expect(IpAddressClassifier::isPublic($ip))->toBeFalse();
})->with([
    '127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0',
    '224.0.0.1', '255.255.255.255', '192.0.2.1', '198.18.0.1', '203.0.113.9',
    '::1', '::', 'fc00::1', 'fe80::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8',
    '64:ff9b::7f00:1', '2002:7f00:1::1', '2001:db8::1',
    'not-an-ip', '',
]);

test('the production egress policy allows https to public addresses only', function (): void {
    $policy = new PublicHttpsPolicy;

    expect($policy->allowsScheme('https'))->toBeTrue()
        ->and($policy->allowsScheme('HTTPS'))->toBeTrue()
        ->and($policy->allowsScheme('http'))->toBeFalse()
        ->and($policy->allowsScheme('file'))->toBeFalse()
        ->and($policy->allowsAddress('8.8.8.8'))->toBeTrue()
        ->and($policy->allowsAddress('127.0.0.1'))->toBeFalse()
        ->and($policy->allowsAddress('169.254.169.254'))->toBeFalse();
});
