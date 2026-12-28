import { describe, expect, test } from 'vitest';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import { createTestServer } from '@pterodactyl/sdk/testing';
import { eggUuidOf, safeImageUrl } from './eggImage';

function serverWith(relationships: unknown): Server {
    const base = createTestServer();

    return { ...base, attributes: { ...base.attributes, relationships } } as unknown as Server;
}

describe('eggUuidOf', () => {
    test('reads the uuid of the included egg', () => {
        expect(eggUuidOf(serverWith({ egg: { attributes: { uuid: 'egg-1' } } }))).toBe('egg-1');
    });

    test.each([
        ['no relationships', undefined],
        ['no egg include', {}],
        ['an egg without attributes', { egg: {} }],
        ['a uuid that is not text', { egg: { attributes: { uuid: 7 } } }],
    ])('is null with %s', (_case, relationships) => {
        expect(eggUuidOf(serverWith(relationships))).toBeNull();
    });
});

describe('safeImageUrl', () => {
    test.each([
        ['https://cdn.example.test/a.png', 'https://cdn.example.test/a.png'],
        ['http://cdn.example.test/a.png', 'http://cdn.example.test/a.png'],
        ['  /art/a.png ', '/art/a.png'],
    ])('accepts %s', (value, expected) => {
        expect(safeImageUrl(value)).toBe(expected);
    });

    test.each([
        null,
        undefined,
        '',
        '   ',
        '//evil.example.test/a.png',
        'javascript:alert(1)',
        'data:image/png,x',
        'a.png',
    ])('rejects %s', (value) => {
        expect(safeImageUrl(value)).toBeNull();
    });
});
