/*
 * What the picker (or a drop) hands over, judged before anything is sent: the editor converts any
 * picture the browser can draw, so only what is not a picture at all, and what no longer fits in
 * the gallery, is turned down here. The panel checks everything again on its side.
 */

/** Mirrors `LoginGallery::MAX_KILOBYTES`: what one stored picture may weigh. */
export const GALLERY_MAX_KILOBYTES = 2048;

export const GALLERY_MAX_BYTES = GALLERY_MAX_KILOBYTES * 1024;

/** Mirrors `LoginGallery::MAX_CAPTION`: the name drawn over a card is a title, not a paragraph. */
export const GALLERY_MAX_CAPTION = 48;

export interface PictureSelection {
    /** In the order they were chosen: the gallery keeps the order they are uploaded in. */
    readonly accepted: readonly File[];
    /** One sentence per file left out, for a person. */
    readonly rejected: readonly string[];
}

/** Whether the browser (or the file's own name) says this could be a picture at all. */
function looksLikePicture(file: File): boolean {
    return file.type === '' ? /\.[a-z0-9]+$/i.test(file.name) : file.type.startsWith('image/');
}

/**
 * Splits a selection into the pictures to upload and the reasons for the rest.
 *
 * @param remaining how many pictures still fit in the gallery
 */
export function selectPictures(files: readonly File[], remaining: number): PictureSelection {
    const accepted: File[] = [];
    const rejected: string[] = [];

    for (const file of files) {
        if (!looksLikePicture(file)) {
            rejected.push(`“${file.name}” is not an image.`);
        } else if (accepted.length >= remaining) {
            rejected.push(`“${file.name}” was left out: the gallery is full.`);
        } else {
            accepted.push(file);
        }
    }

    return { accepted, rejected };
}
