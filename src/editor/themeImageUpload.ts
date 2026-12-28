import { responseStatus } from '../core/api/request';
import { uploadThemeImage, type ThemeSettingData } from './editorApi';

/** What the panel stores as it is; everything else is turned into a PNG first. */
const STORED_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/svg+xml'];

/** What the panel's image uploads accept (its IMAGES set): what a converted picture has to become. */
export const STORABLE_IMAGE_TYPES: readonly string[] = [
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'image/avif',
];

/** The longest side of a converted image: enough for a full-screen background, far below the size limit. */
const MAX_SIDE = 2560;

/** The size an SVG that names none is drawn at. */
const UNSIZED_SIDE = 1024;

/** Larger than any artwork a panel needs: decoding one costs more memory than the browser should spend. */
export const MAX_SOURCE_BYTES = 32 * 1024 * 1024;

/** Quality steps of the re-encoding, used in order while the picture is still too large. */
const QUALITIES = [0.9, 0.78, 0.62, 0.5];

/** How far one step may shrink the picture, whatever the size says. */
const MIN_STEP_SCALE = 0.4;

async function drawable(file: File): Promise<HTMLImageElement> {
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();

        return image;
    } catch (cause) {
        throw new Error(`This browser cannot read "${file.name}". Save it as PNG, JPEG, WebP or SVG.`, { cause });
    } finally {
        URL.revokeObjectURL(url);
    }
}

/** The picture drawn at the given size, encoded once. */
async function encode(
    image: HTMLImageElement,
    width: number,
    height: number,
    type: string,
    quality?: number
): Promise<Blob | null> {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);

    return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** The drawn size of a picture: its own, scaled down when it is larger than any screen needs. */
function drawnSize(image: HTMLImageElement): { readonly width: number; readonly height: number } {
    const width = image.naturalWidth || UNSIZED_SIDE;
    const height = image.naturalHeight || UNSIZED_SIDE;
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));

    return { width: width * scale, height: height * scale };
}

/** The converted bytes as a file named after the original, with the extension the browser produced. */
function converted(file: File, blob: Blob): File {
    const type = blob.type === '' ? 'image/png' : blob.type;
    const extension = type === 'image/jpeg' ? 'jpg' : type.replace('image/', '');

    return new File([blob], `${file.name.replace(/\.[^.]*$/, '')}.${extension}`, { type });
}

/** The picture as a PNG, scaled down when it is larger than any screen needs. */
export async function toPng(file: File): Promise<File> {
    const image = await drawable(file);
    const { width, height } = drawnSize(image);
    const blob = await encode(image, width, height, 'image/png');
    if (blob === null) throw new Error(`"${file.name}" could not be converted to PNG.`);

    return new File([blob], `${file.name.replace(/\.[^.]*$/, '')}.png`, { type: 'image/png' });
}

/**
 * A picture the panel stores, within `maxBytes`: one that already is returns untouched, anything
 * else (HEIC, BMP, TIFF, SVG, a 12 MB photo) is drawn again as a WebP — PNG where the browser
 * encodes no WebP — and shrunk step by step until it fits.
 */
export async function toStorableImage(file: File, maxBytes: number): Promise<File> {
    if (STORABLE_IMAGE_TYPES.includes(file.type) && file.size <= maxBytes) return file;
    if (file.size > MAX_SOURCE_BYTES) {
        throw new Error(`"${file.name}" is too large to open. Export it under 32 MB and upload it again.`);
    }

    const image = await drawable(file);
    let { width, height } = drawnSize(image);
    let smallest: File | null = null;

    for (const quality of QUALITIES) {
        const blob = await encode(image, width, height, 'image/webp', quality);
        if (blob === null) break;
        const candidate = converted(file, blob);
        if (blob.size <= maxBytes) return candidate;
        if (smallest === null || candidate.size < smallest.size) smallest = candidate;
        // Area scales with the bytes: aim just past the budget, and never shrink by more than a step.
        const factor = Math.max(MIN_STEP_SCALE, Math.sqrt(maxBytes / blob.size) * 0.9);
        width *= factor;
        height *= factor;
    }

    if (smallest === null) {
        // No WebP encoder: a PNG of the same drawing is still something the panel stores.
        const fallback = await toPng(file);
        if (fallback.size <= maxBytes) return fallback;
        smallest = fallback;
    }

    throw new Error(
        `"${file.name}" is still ${Math.ceil(smallest.size / 1024)} KB after compressing it. Upload a smaller picture.`
    );
}

/**
 * Uploads any picture the browser can draw. The panel refuses some formats, large files, and SVGs with
 * the metadata Illustrator and Inkscape add; those are uploaded as a PNG of the same picture.
 */
export async function uploadAnyThemeImage(setting: string, file: File): Promise<readonly ThemeSettingData[]> {
    if (!STORED_TYPES.includes(file.type)) return uploadThemeImage(setting, await toPng(file));
    try {
        return await uploadThemeImage(setting, file);
    } catch (error) {
        const status = responseStatus(error);
        if (status !== 422 && status !== 413) throw error;

        return uploadThemeImage(setting, await toPng(file));
    }
}
