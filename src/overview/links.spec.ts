import { describe, expect, test } from 'vitest';
import { externalHttpLink, safeLink } from './links';

/*
 * Link hygiene for URLs that come from panel data (announcements, billing). These values end up
 * in an anchor's href, so every rejected scheme/credential case is a regression guard: the
 * function must never hand a javascript:, data:, protocol-relative or credential-bearing URL on.
 */

describe('safeLink', () => {
    test.each([null, undefined, '', '   ', '\n\t'])('returns null for the empty value %j', (value) => {
        expect(safeLink(value)).toBeNull();
    });

    test('accepts a same-site path and marks it internal', () => {
        expect(safeLink('/store')).toEqual({ href: '/store', external: false });
        expect(safeLink('/store?plan=ram#top')).toEqual({ href: '/store?plan=ram#top', external: false });
    });

    test('trims surrounding whitespace before deciding', () => {
        expect(safeLink('  /store  ')).toEqual({ href: '/store', external: false });
        expect(safeLink('  https://example.com/x  ')).toEqual({ href: 'https://example.com/x', external: true });
    });

    test.each(['https://example.com', 'http://example.com/path?q=1', 'https://example.com:8443/a'])(
        'accepts the absolute http(s) URL %s as external',
        (value) => {
            expect(safeLink(value)).toEqual({ href: value, external: true });
        }
    );

    test.each([
        ['javascript:alert(1)', 'javascript scheme'],
        ['JaVaScRiPt:alert(1)', 'mixed-case javascript scheme'],
        ['data:text/html,<script>alert(1)</script>', 'data URL'],
        ['vbscript:msgbox(1)', 'vbscript scheme'],
        ['file:///etc/passwd', 'file URL'],
        ['ftp://example.com/a', 'ftp URL'],
        ['mailto:a@b.c', 'mailto is not an anchor target here'],
        ['//evil.example/path', 'protocol-relative URL'],
        ['///evil.example/path', 'extra-slash protocol-relative URL'],
        ['/\\evil.example', 'backslash-smuggled path'],
        ['/\\/evil.example', 'backslash + slash-smuggled path'],
        ['/\t/evil.example', 'tab-smuggled authority'],
        ['/\n/evil.example', 'newline-smuggled authority'],
        ['example.com/path', 'scheme-relative text'],
        ['not a url', 'garbage'],
    ])('refuses %s (%s)', (value) => {
        expect(safeLink(value)).toBeNull();
    });

    test.each(['https://user:pass@example.com/', 'https://user@example.com/', 'http://:pass@example.com/'])(
        'refuses a URL with embedded credentials: %s',
        (value) => {
            expect(safeLink(value)).toBeNull();
        }
    );

    test('accepts a same-site path with repeated or trailing slashes', () => {
        expect(safeLink('/store//')).toEqual({ href: '/store//', external: false });
        expect(safeLink('/a//b')).toEqual({ href: '/a//b', external: false });
    });

    test('refuses a malformed path the URL parser cannot resolve, instead of throwing', () => {
        // `/\` + `%` turns into an authority with an invalid host: both URL resolutions throw.
        expect(() => safeLink('/\\%')).not.toThrow();
        expect(safeLink('/\\%')).toBeNull();
    });

    test('does not throw on an extremely long path and treats it as unsafe', () => {
        expect(() => safeLink('/'.repeat(100))).not.toThrow();
        expect(safeLink('/'.repeat(100))).toBeNull();
    });

    test('accepts a path with an @ in it (no authority to confuse)', () => {
        expect(safeLink('/users/@me')).toEqual({ href: '/users/@me', external: false });
    });
});

describe('externalHttpLink', () => {
    test('returns the URL only when it is an absolute http(s) link', () => {
        expect(externalHttpLink('https://billing.example.com/upgrade')).toBe('https://billing.example.com/upgrade');
        expect(externalHttpLink('http://billing.example.com')).toBe('http://billing.example.com');
    });

    test.each(['/store', 'mailto:a@b.c', 'javascript:alert(1)', '//evil.example', '', null, undefined, 'nope'])(
        'returns null for the non-absolute or unsafe value %j',
        (value) => {
            expect(externalHttpLink(value)).toBeNull();
        }
    );

    test('refuses credentials in an otherwise valid URL', () => {
        expect(externalHttpLink('https://user:pass@billing.example.com')).toBeNull();
    });
});
