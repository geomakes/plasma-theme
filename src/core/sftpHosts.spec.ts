import { describe, expect, test } from 'vitest';
import { applySftpHostOverride, parseSftpHostOverrides } from './sftpHosts';

/*
 * SFTP host overrides: one `from=to` mapping per line, fed from a free-text admin setting.
 * The parser is the boundary between that free text and the host the theme displays, so every
 * malformed shape is pinned here.
 */

describe('parseSftpHostOverrides', () => {
    test('returns an empty map for a missing or blank value', () => {
        expect(parseSftpHostOverrides(null).size).toBe(0);
        expect(parseSftpHostOverrides(undefined).size).toBe(0);
        expect(parseSftpHostOverrides('').size).toBe(0);
        expect(parseSftpHostOverrides('   \n\t\n').size).toBe(0);
        expect(parseSftpHostOverrides({ unexpected: 'object' }).size).toBe(0);
    });

    test('parses one mapping per line, trimming around both sides', () => {
        const map = parseSftpHostOverrides('  10.0.0.5 = play.example.com  \n10.0.0.6= mc.example.com ');

        expect([...map]).toEqual([
            ['10.0.0.5', 'play.example.com'],
            ['10.0.0.6', 'mc.example.com'],
        ]);
    });

    test('lowercases the source host only, keeping the display FQDN as written', () => {
        const map = parseSftpHostOverrides('PLAY.Example.COM = My.Host.Example');

        expect(map.get('play.example.com')).toBe('My.Host.Example');
    });

    test('skips comment lines and blank lines anywhere in the text', () => {
        const map = parseSftpHostOverrides(
            '# a comment\n\n10.0.0.5=play.example.com\n   # indented comment\n10.0.0.6=mc.example.com'
        );

        expect([...map.keys()]).toEqual(['10.0.0.5', '10.0.0.6']);
    });

    test('skips lines without a usable mapping', () => {
        const map = parseSftpHostOverrides('just some text\n=only-target\nsource=\n= \n10.0.0.5=play.example.com');

        expect([...map]).toEqual([['10.0.0.5', 'play.example.com']]);
    });

    test('a later mapping for the same source wins', () => {
        const map = parseSftpHostOverrides('10.0.0.5=old.example.com\n10.0.0.5=new.example.com');

        expect(map.get('10.0.0.5')).toBe('new.example.com');
        expect(map.size).toBe(1);
    });

    test('splits on the first "=" so a target may contain the character', () => {
        const map = parseSftpHostOverrides('10.0.0.5=host.example.com/path?x=1');

        expect(map.get('10.0.0.5')).toBe('host.example.com/path?x=1');
    });

    test('a leading "#" comment may contain "=" and is still ignored', () => {
        const map = parseSftpHostOverrides('# 10.0.0.5=not-a-mapping\n#=ignored\n10.0.0.6=ok.example.com');

        expect([...map]).toEqual([['10.0.0.6', 'ok.example.com']]);
    });

    test('an indented comment is ignored even when it contains "="', () => {
        const map = parseSftpHostOverrides('   # 10.0.0.5=not-a-mapping\n10.0.0.6=ok.example.com');

        expect([...map]).toEqual([['10.0.0.6', 'ok.example.com']]);
    });

    test('a target that ends with # is kept (the line is not a comment)', () => {
        expect(parseSftpHostOverrides('10.0.0.5=host.example.com#').get('10.0.0.5')).toBe('host.example.com#');
    });

    test('a mapping without a source or without a target is dropped', () => {
        expect([...parseSftpHostOverrides('=only-target\nsource=\n= ')]).toEqual([]);
    });

    test('handles Windows line endings', () => {
        const map = parseSftpHostOverrides('10.0.0.5=play.example.com\r\n10.0.0.6=mc.example.com\r\n');

        expect(map.get('10.0.0.5')).toBe('play.example.com');
        expect(map.get('10.0.0.6')).toBe('mc.example.com');
    });
});

describe('applySftpHostOverride', () => {
    const setting = '10.0.0.5=play.example.com\n10.0.0.6=mc.example.com';

    test('maps a host regardless of the casing or padding of the lookup', () => {
        expect(applySftpHostOverride('10.0.0.5', setting)).toBe('play.example.com');
        expect(applySftpHostOverride('  10.0.0.5  ', setting)).toBe('play.example.com');
    });

    test('lookups are case-insensitive on the host as well as on the map keys', () => {
        expect(applySftpHostOverride('PLAY.Example.COM', 'play.example.com=mapped.example.com')).toBe(
            'mapped.example.com'
        );
    });

    test('returns the incoming host untouched when no mapping applies', () => {
        expect(applySftpHostOverride('203.0.113.9', setting)).toBe('203.0.113.9');
        expect(applySftpHostOverride('unmapped.example.com', null)).toBe('unmapped.example.com');
    });

    test('does not resolve a mapping through a partial or suffix match', () => {
        expect(applySftpHostOverride('5', setting)).toBe('5');
        expect(applySftpHostOverride('10.0.0.55', setting)).toBe('10.0.0.55');
    });
});
