import { describe, expect, test } from 'vitest';
import { formDataBodySerializer } from './formDataSerializer';

/*
 * Multipart serialization for the egg-image upload: the only piece of the generated API client's
 * transport the SDK does not export. Everything the server will read back must survive the trip:
 * strings, files (Blob/File), dates as ISO, arrays as repeated keys and plain values as JSON.
 */
const serialize = (body: unknown): FormData => formDataBodySerializer.bodySerializer(body);

const entries = (form: FormData): [string, FormDataEntryValue][] => [...form.entries()];

describe('formDataBodySerializer', () => {
    test('returns an empty FormData for null, undefined and primitives', () => {
        expect(entries(serialize(null))).toEqual([]);
        expect(entries(serialize(undefined))).toEqual([]);
        expect(entries(serialize('text'))).toEqual([]);
        expect(entries(serialize(42))).toEqual([]);
    });

    test('appends strings, Blobs and Files under their field name', () => {
        const blob = new Blob(['png-bytes'], { type: 'image/png' });
        const file = new File(['file-bytes'], 'logo.png', { type: 'image/png' });
        const form = serialize({ name: 'Plasma', image: blob, logo: file });
        const rows = entries(form);

        expect(rows).toHaveLength(3);
        expect(rows[0]).toEqual(['name', 'Plasma']);
        expect(rows[1]?.[0]).toBe('image');
        expect(rows[1]?.[1]).toBeInstanceOf(Blob);
        expect(rows[2]?.[0]).toBe('logo');
        expect(rows[2]?.[1]).toHaveProperty('name', 'logo.png');
    });

    test('skips null and undefined fields', () => {
        expect(entries(serialize({ a: 'x', b: null, c: undefined, d: 'y' }))).toEqual([
            ['a', 'x'],
            ['d', 'y'],
        ]);
    });

    test('serializes dates as ISO strings and other scalars as JSON', () => {
        const date = new Date('2026-12-21T10:00:00.000Z');
        const rows = entries(serialize({ at: date, count: 3, enabled: true, meta: { a: 1 } }));

        expect(rows).toContainEqual(['at', '2026-12-21T10:00:00.000Z']);
        expect(rows).toContainEqual(['count', '3']);
        expect(rows).toContainEqual(['enabled', 'true']);
        expect(rows).toContainEqual(['meta', '{"a":1}']);
    });

    test('expands arrays into repeated keys; an empty array appends nothing', () => {
        const rows = entries(serialize({ tags: ['minecraft', 'java'], empty: [] }));

        expect(rows.filter(([key]) => key === 'tags')).toEqual([
            ['tags', 'minecraft'],
            ['tags', 'java'],
        ]);
        expect(rows.filter(([key]) => key === 'empty')).toEqual([]);
    });

    test('serializes array items with the same rules (null inside an array becomes JSON "null")', () => {
        const rows = entries(serialize({ mixed: [1, null, 'two', { a: 1 }] }));

        expect(rows).toEqual([
            ['mixed', '1'],
            ['mixed', 'null'],
            ['mixed', 'two'],
            ['mixed', '{"a":1}'],
        ]);
    });
});
