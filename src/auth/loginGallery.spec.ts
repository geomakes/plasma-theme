import { afterEach, describe, expect, test, vi } from 'vitest';
import { artColumns, fetchLoginArt, type LoginArtwork } from './loginGallery';
import { installFetch } from './testSupport';

const artwork = (id: string, image: string, name: string | null = null): LoginArtwork => ({ id, name, image });

afterEach(() => vi.unstubAllGlobals());

describe('fetchLoginArt', () => {
    test('reads the public gallery and fills in the caption an upload has not got', async () => {
        installFetch({
            '/plasma/gallery': {
                body: {
                    data: [
                        { id: 'a', image: '/extension-files/plasma-theme/a.png' },
                        { id: 'b', name: 'Paper', image: '/extension-files/plasma-theme/b.webp' },
                    ],
                },
            },
        });

        await expect(fetchLoginArt()).resolves.toEqual([
            artwork('a', '/extension-files/plasma-theme/a.png'),
            artwork('b', '/extension-files/plasma-theme/b.webp', 'Paper'),
        ]);
    });

    test('refuses art that is not a path on this panel, so no payload can point the login elsewhere', async () => {
        installFetch({
            '/plasma/gallery': { body: { data: [{ id: 'a', image: 'https://cdn.example/evil.png' }] } },
        });

        await expect(fetchLoginArt()).rejects.toThrow();
    });

    test('a failed request is an error the caller can fall back from', async () => {
        installFetch({ '/plasma/gallery': { status: 500 } });

        await expect(fetchLoginArt()).rejects.toThrow('status 500');
    });
});

describe('artColumns', () => {
    test('is empty when nothing was uploaded', () => {
        expect(artColumns([])).toEqual([]);
    });

    test('fills three columns of four by cycling through the pictures', () => {
        const art = [artwork('a', '/a.png'), artwork('b', '/b.png'), artwork('c', '/c.png')];

        const columns = artColumns(art);

        expect(columns.map((column) => column.map((entry) => entry.id))).toEqual([
            ['a', 'b', 'c', 'a'],
            ['b', 'c', 'a', 'b'],
            ['c', 'a', 'b', 'c'],
        ]);
    });

    test('twelve pictures fill the marquee once each, in the order they were uploaded', () => {
        const art = Array.from({ length: 12 }, (_, index) => artwork(String(index), `/${index}.png`));

        const columns = artColumns(art);

        expect(columns.flat().map((entry) => entry.id)).toEqual(art.map((entry) => entry.id));
    });

    test('one picture still fills the composition', () => {
        const columns = artColumns([artwork('only', '/only.png')]);

        expect(columns).toHaveLength(3);
        expect(columns.every((column) => column.length === 4)).toBe(true);
    });
});
