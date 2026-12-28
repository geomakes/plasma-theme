import { z } from '../core/zod';
import { serverApiPath } from '../core/api/endpoints';
import { getJson, responseStatus, sendWithoutBody } from '../core/api/request';
import { kindOfFile, type FileKind, type FileObject } from './fileBrowser';

/*
 * Plasma's file trash: the extension moves items to `/plasma_trash` and restores them from there
 * (`POST /trash`, `POST /trash/restore`). The backend has no listing endpoint, so the trash panel
 * reads the folder through the panel's own directory listing and removes items permanently through
 * the panel's delete endpoint, both scoped to `/plasma_trash`. The extension itself never lists.
 */

const TRASH_DIRECTORY = 'plasma_trash';

const fileAttributesSchema = z.object({
    name: z.string(),
    mode: z.string().nullable(),
    mode_bits: z.string().nullable(),
    size: z.number().nullable(),
    is_file: z.boolean(),
    is_symlink: z.boolean(),
    mimetype: z.string(),
    created_at: z.string(),
    modified_at: z.string(),
});

const fileObjectSchema = z.object({ object: z.string(), attributes: fileAttributesSchema });
const listingSchema = z.object({ object: z.string(), data: z.array(fileObjectSchema) });

export interface TrashedFile {
    readonly name: string;
    readonly kind: FileKind;
    readonly size: number;
    readonly modifiedAt: string;
    /** The row's file object, as the panel's list endpoint returns it. */
    readonly file: FileObject;
}

function coreServerPath(serverUuid: string, suffix: string): string {
    return `/api/client/servers/${encodeURIComponent(serverUuid)}${suffix}`;
}

/** Reads `/plasma_trash`; a missing folder is an empty trash (it is created on the first deletion). */
export async function listTrash(serverUuid: string): Promise<readonly TrashedFile[]> {
    let response: z.output<typeof listingSchema>;

    try {
        response = await getJson(coreServerPath(serverUuid, '/files/list'), listingSchema, {
            params: { directory: `/${TRASH_DIRECTORY}` },
        });
    } catch (cause) {
        if (responseStatus(cause) === 404) return [];
        throw cause;
    }

    return response.data
        .map((file): TrashedFile => {
            const { name, size, modified_at: modifiedAt } = file.attributes;

            return { name, kind: kindOfFile(file), size: size ?? 0, modifiedAt, file };
        })
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
}

/** Moves items of `directory` into the trash (Plasma extension endpoint). */
export async function moveToTrash(serverUuid: string, directory: string, files: readonly string[]): Promise<void> {
    await sendWithoutBody('post', serverApiPath(serverUuid, 'trash'), { directory, files });
}

/** Restores names inside `/plasma_trash` to where they came from (Plasma extension endpoint). */
export async function restoreFromTrash(serverUuid: string, files: readonly string[]): Promise<void> {
    await sendWithoutBody('post', serverApiPath(serverUuid, 'trash/restore'), { files });
}

/** Permanently deletes names that are already inside `/plasma_trash` through the panel's delete endpoint. */
export async function deleteFromTrash(serverUuid: string, files: readonly string[]): Promise<void> {
    await sendWithoutBody('post', coreServerPath(serverUuid, '/files/delete'), {
        root: `/${TRASH_DIRECTORY}`,
        files,
    });
}
