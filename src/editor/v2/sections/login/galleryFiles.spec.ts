import { describe, expect, test } from 'vitest';
import { GALLERY_MAX_BYTES, GALLERY_MAX_KILOBYTES, selectPictures } from './galleryFiles';

const file = (name: string, type: string) => new File(['x'], name, { type });

describe('selectPictures', () => {
    test('keeps every picture, in the order it was chosen', () => {
        const chosen = [file('b.png', 'image/png'), file('a.heic', 'image/heic'), file('c.svg', 'image/svg+xml')];

        const { accepted, rejected } = selectPictures(chosen, 24);

        expect(accepted.map((picture) => picture.name)).toEqual(['b.png', 'a.heic', 'c.svg']);
        expect(rejected).toEqual([]);
    });

    test('a file the browser typed as something else is named, not sent', () => {
        const { accepted, rejected } = selectPictures([file('notes.pdf', 'application/pdf')], 24);

        expect(accepted).toEqual([]);
        expect(rejected).toEqual(['“notes.pdf” is not an image.']);
    });

    test('a file with no type is left to the converter when it has an extension at all', () => {
        const { accepted, rejected } = selectPictures([file('scan.heic', ''), file('clipboard', '')], 24);

        expect(accepted.map((picture) => picture.name)).toEqual(['scan.heic']);
        expect(rejected).toEqual(['“clipboard” is not an image.']);
    });

    test('says which pictures no longer fit, and never goes over what is free', () => {
        const chosen = [file('1.png', 'image/png'), file('2.png', 'image/png'), file('3.png', 'image/png')];

        expect(selectPictures(chosen, 1)).toEqual({
            accepted: [chosen[0]],
            rejected: ['“2.png” was left out: the gallery is full.', '“3.png” was left out: the gallery is full.'],
        });
        expect(selectPictures(chosen, 0).accepted).toEqual([]);
    });

    test('the size limit mirrors what the panel stores', () => {
        expect(GALLERY_MAX_KILOBYTES).toBe(2048);
        expect(GALLERY_MAX_BYTES).toBe(2048 * 1024);
    });
});
