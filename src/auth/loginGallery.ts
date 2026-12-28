import { useQuery } from '@tanstack/react-query';
import { z } from '../core/zod';
import { rootPath } from '../core/api/endpoints';

/*
 * The art of the sign-in panel (`GET /plasma/gallery`, GalleryController): the pictures an
 * administrator uploaded in the Theme Editor, or the egg cover images when none were. It is the
 * only public endpoint the login page reads besides the OAuth providers. The theme ships no artwork:
 * a failed or empty answer leaves the panel with its gradient.
 *
 * `image` must be a path on this panel (`/extension-files/...`): the login page is the one screen
 * an unauthenticated visitor sees, so no absolute URL from a payload is ever rendered.
 */

const artworkSchema = z.object({
    id: z.string().min(1),
    /** The caption drawn over the card; null when the picture was not given one. */
    name: z.string().nullable().default(null),
    image: z.string().regex(/^\/(?!\/)\S+$/),
});

export const loginArtResponseSchema = z.object({ data: z.array(artworkSchema) });

export type LoginArtwork = z.output<typeof artworkSchema>;

export async function fetchLoginArt(signal?: AbortSignal): Promise<readonly LoginArtwork[]> {
    const response = await fetch(rootPath('gallery'), {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
        ...(signal === undefined ? {} : { signal }),
    });

    if (!response.ok) {
        throw new Error(`The sign-in gallery request failed with status ${response.status}.`);
    }

    const payload: unknown = await response.json();

    return loginArtResponseSchema.parse(payload).data;
}

export const LOGIN_ART_QUERY_KEY = ['plasma', 'login-art'] as const;

export function useLoginArt() {
    return useQuery({
        queryKey: LOGIN_ART_QUERY_KEY,
        queryFn: ({ signal }) => fetchLoginArt(signal),
        retry: false,
    });
}

/**
 * The art laid out as the marquee stacks it: `columns` columns of `perColumn` cards each, filled
 * by cycling through the pictures, so one upload already fills the composition and twelve fill it
 * without repeating. Empty when nothing was uploaded.
 */
export function artColumns(
    art: readonly LoginArtwork[],
    columns = 3,
    perColumn = 4
): readonly (readonly LoginArtwork[])[] {
    if (art.length === 0) return [];

    return Array.from({ length: columns }, (_, column) =>
        Array.from({ length: perColumn }, (_, row) => art[(column * perColumn + row) % art.length]!)
    );
}
