<?php

declare(strict_types=1);

namespace Plasma\Security;

/**
 * Which URL strings Plasma accepts from administrators. Values end up as `href`
 * attributes for every user or as outbound request targets, so anything that is not
 * a same-site path or an http(s) URL (javascript:, data:, vbscript:, protocol-relative
 * `//host`, backslash tricks, embedded credentials, control characters) is refused.
 */
final class UrlPolicy
{
    /** A same-site path (`/…`) or an absolute http(s) URL without credentials. */
    public static function isNavigable(string $url): bool
    {
        if (! self::hasOnlyVisibleCharacters($url)) {
            return false;
        }

        if (str_starts_with($url, '/')) {
            return ! str_starts_with($url, '//');
        }

        return self::isAbsolute($url, ['http', 'https']);
    }

    /** The base URL of a billing installation: https, a host, optional port and path, nothing else. */
    public static function isBillingEndpoint(string $url): bool
    {
        if (! self::hasOnlyVisibleCharacters($url) || ! self::isAbsolute($url, ['https'])) {
            return false;
        }

        $parts = parse_url($url);

        return is_array($parts) && ! isset($parts['query']) && ! isset($parts['fragment']);
    }

    /** @param list<string> $schemes */
    private static function isAbsolute(string $url, array $schemes): bool
    {
        $parts = parse_url($url);
        if (! is_array($parts) || ! isset($parts['scheme'], $parts['host'])) {
            return false;
        }

        if (! in_array(mb_strtolower($parts['scheme']), $schemes, true) || $parts['host'] === '') {
            return false;
        }

        if (isset($parts['user']) || isset($parts['pass'])) {
            return false;
        }

        // parse_url() is lenient; require the canonical "scheme://" form it parsed.
        return preg_match('~^[a-z][a-z0-9+.-]*://[^/?#]~i', $url) === 1;
    }

    /** Rejects whitespace, control characters and backslashes, which browsers rewrite. */
    private static function hasOnlyVisibleCharacters(string $url): bool
    {
        return $url !== '' && preg_match('~[\s\x00-\x1F\x7F\\\\]~u', $url) === 0 && mb_check_encoding($url, 'UTF-8');
    }
}
