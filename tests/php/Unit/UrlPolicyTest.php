<?php

declare(strict_types=1);

use Plasma\Security\UrlPolicy;

test('accepts same-site paths and http(s) URLs as navigable', function (string $url): void {
    expect(UrlPolicy::isNavigable($url))->toBeTrue();
})->with([
    '/',
    '/server/abc/files',
    '/panel/plasma?tab=theme',
    'https://example.com/docs',
    'http://example.com',
    'https://example.com:8443/a/b?x=1#y',
]);

test('rejects dangerous or malformed link targets', function (string $url): void {
    expect(UrlPolicy::isNavigable($url))->toBeFalse();
})->with([
    '',
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    '//evil.example',
    '///evil.example',
    '\\\\evil.example',
    '/ok\\evil',
    'https://exa mple.com',
    "https://example.com\n/x",
    'https://user:pass@example.com',
    'ftp://example.com/file',
    'file:///etc/passwd',
    'example.com/path',
]);

test('billing endpoints are https only and carry no credentials, query or fragment', function (string $url): void {
    expect(UrlPolicy::isBillingEndpoint($url))->toBeTrue();
})->with([
    'https://billing.example.com',
    'https://billing.example.com/',
    'https://billing.example.com/panel',
    'https://billing.example.com:8443/path/sub',
]);

test('rejects unsafe billing endpoints', function (string $url): void {
    expect(UrlPolicy::isBillingEndpoint($url))->toBeFalse();
})->with([
    'http://billing.example.com',
    'https://billing.example.com?x=1',
    'https://billing.example.com/#frag',
    'https://user:pass@billing.example.com',
    'javascript:alert(1)',
    'https://billing.example.com\\evil',
    'https://billing.example.com'."\x00",
    '//billing.example.com',
]);
