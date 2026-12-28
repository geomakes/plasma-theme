import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { uploadThemeImage } from './editorApi';
import { MAX_SOURCE_BYTES, toPng, toStorableImage, uploadAnyThemeImage } from './themeImageUpload';

vi.mock('./editorApi', () => ({ uploadThemeImage: vi.fn() }));

const picture = { width: 200, height: 50, readable: true };
const drawn: { width: number; height: number }[] = [];
const encoded: { type: string | undefined; quality: number | undefined }[] = [];
let blob: Blob | null = null;
/** When set, each `toBlob` call takes the next blob: a re-encoding that shrinks step by step. */
let blobs: Blob[] | null = null;

const file = (name: string, type: string) => new File(['x'], name, { type });
const sized = (name: string, type: string, bytes: number) => new File([new Uint8Array(bytes)], name, { type });
const webp = (bytes: number) => new Blob([new Uint8Array(bytes)], { type: 'image/webp' });
const refused = (status: number) => Object.assign(new Error('refused'), { response: { status } });
const sent = () => vi.mocked(uploadThemeImage).mock.calls.map(([, sentFile]) => `${sentFile.name} ${sentFile.type}`);

beforeEach(() => {
    Object.assign(picture, { width: 200, height: 50, readable: true });
    drawn.length = 0;
    encoded.length = 0;
    blob = new Blob(['png'], { type: 'image/png' });
    blobs = null;
    vi.mocked(uploadThemeImage).mockReset().mockResolvedValue([]);
    vi.stubGlobal(
        'Image',
        class {
            src = '';
            naturalWidth = picture.width;
            naturalHeight = picture.height;
            decode = () => (picture.readable ? Promise.resolve() : Promise.reject(new Error('undecodable')));
        }
    );
    URL.createObjectURL = vi.fn(() => 'blob:picture');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage: (_image: unknown, _x: number, _y: number, width: number, height: number) =>
            drawn.push({ width, height }),
    } as unknown as RenderingContext);
    // A browser encodes WebP (the queue, one blob per attempt) and PNG (`blob`) separately.
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type, quality) => {
        encoded.push({ type, quality });
        done(blobs !== null && type === 'image/webp' ? (blobs.shift() ?? null) : blob);
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('uploadAnyThemeImage', () => {
    test.each(['png', 'jpeg', 'gif', 'webp', 'avif', 'svg+xml'])('image/%s is stored as it is', async (type) => {
        await uploadAnyThemeImage('logo_dark', file('logo', `image/${type}`));
        expect(sent()).toEqual([`logo image/${type}`]);
    });

    test.each(['image/x-icon', 'image/bmp', ''])('"%s" is turned into a PNG first', async (type) => {
        await uploadAnyThemeImage('favicon', file('my.brand.ico', type));
        expect(sent()).toEqual(['my.brand.png image/png']);
        expect(vi.mocked(uploadThemeImage).mock.calls[0]?.[0]).toBe('favicon');
    });

    test.each([422, 413])('a picture the panel refuses with %i is sent again as a PNG', async (status) => {
        vi.mocked(uploadThemeImage).mockRejectedValueOnce(refused(status));
        await uploadAnyThemeImage('logo_dark', file('inkscape.svg', 'image/svg+xml'));
        expect(sent()).toEqual(['inkscape.svg image/svg+xml', 'inkscape.png image/png']);
    });

    test('any other failure is reported, not retried', async () => {
        vi.mocked(uploadThemeImage).mockRejectedValue(refused(500));
        await expect(uploadAnyThemeImage('logo_dark', file('a.png', 'image/png'))).rejects.toThrow('refused');
        expect(sent()).toHaveLength(1);
    });
});

describe('toPng', () => {
    test('scales a huge picture down and keeps its shape', async () => {
        Object.assign(picture, { width: 5120, height: 1280 });
        await toPng(file('big.tiff', 'image/tiff'));
        expect(drawn).toEqual([{ width: 2560, height: 640 }]);
    });

    test('never scales a small one up, and gives an unsized SVG a size', async () => {
        await toPng(file('small.bmp', 'image/bmp'));
        Object.assign(picture, { width: 0, height: 0 });
        await toPng(file('unsized.svg', 'image/svg+xml'));
        expect(drawn).toEqual([
            { width: 200, height: 50 },
            { width: 1024, height: 1024 },
        ]);
    });

    test('says which file cannot be read or converted, and frees it', async () => {
        picture.readable = false;
        await expect(toPng(file('photo.heic', 'image/heic'))).rejects.toThrow('cannot read "photo.heic"');
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:picture');
        picture.readable = true;
        blob = null;
        await expect(toPng(file('photo.bmp', 'image/bmp'))).rejects.toThrow('"photo.bmp" could not be converted');
    });
});

describe('toStorableImage', () => {
    const limit = 2048 * 1024;

    test('a picture the panel stores, within the limit, is uploaded untouched', async () => {
        const original = sized('cover.png', 'image/png', 1024);

        await expect(toStorableImage(original, limit)).resolves.toBe(original);
        expect(encoded).toEqual([]);
    });

    test('a format the panel refuses is re-encoded, whatever its size', async () => {
        blobs = [webp(900)];

        const result = await toStorableImage(sized('photo.heic', 'image/heic', 900), limit);

        expect(`${result.name} ${result.type}`).toBe('photo.webp image/webp');
        expect(encoded).toEqual([{ type: 'image/webp', quality: 0.9 }]);
    });

    test('a picture over the limit is compressed and scaled until it fits', async () => {
        Object.assign(picture, { width: 4000, height: 3000 });
        blobs = [webp(6 * 1024 * 1024), webp(3 * 1024 * 1024), webp(limit - 1)];

        const result = await toStorableImage(sized('holiday.jpg', 'image/jpeg', 9 * 1024 * 1024), limit);

        expect(result.size).toBe(limit - 1);
        expect(encoded.map(({ quality }) => quality)).toEqual([0.9, 0.78, 0.62]);
        // Each step draws a smaller picture, starting from the one that fits 2560 px.
        expect(drawn.map(({ width }) => width)).toEqual([2560, 1330, 978]);
    });

    test('a file too large to even open is refused before it is decoded', async () => {
        await expect(toStorableImage(sized('raw.tif', 'image/tiff', MAX_SOURCE_BYTES + 1), limit)).rejects.toThrow(
            'too large to open'
        );
        expect(drawn).toEqual([]);
    });

    test('a picture that never fits says how large it still is', async () => {
        blobs = [webp(9 * limit), webp(8 * limit), webp(7 * limit), webp(6 * limit)];

        await expect(toStorableImage(sized('poster.png', 'image/png', 10 * limit), limit)).rejects.toThrow(
            `"poster.png" is still ${6 * 2048} KB after compressing it.`
        );
    });

    test('a browser with no WebP encoder falls back to a PNG of the same drawing', async () => {
        blobs = [];
        blob = new Blob([new Uint8Array(1024)], { type: 'image/png' });

        const result = await toStorableImage(sized('photo.heic', 'image/heic', 4 * 1024), limit);

        expect(`${result.name} ${result.type}`).toBe('photo.png image/png');
    });
});
