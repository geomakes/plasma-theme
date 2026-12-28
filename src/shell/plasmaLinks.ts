import { useQuery } from '@tanstack/react-query';
import { clientApiPath } from '../core/api/endpoints';
import { getJson } from '../core/api/request';
import { plasmaLinksResponseSchema, type PlasmaLink } from '../core/navModel';

/** The query key of the public link tree; the Theme Editor invalidates it after saving links. */
export const PLASMA_LINKS_QUERY_KEY = ['plasma-theme', 'links'] as const;

/**
 * The admin-managed links (enabled rows only, filtered server-side). While they load or when the
 * request fails, the shell draws the panel's own navigation, so a failure never empties the menu.
 */
export function usePlasmaLinks(): readonly PlasmaLink[] {
    const { data } = useQuery({
        queryKey: PLASMA_LINKS_QUERY_KEY,
        queryFn: async ({ signal }) =>
            (await getJson(clientApiPath('links'), plasmaLinksResponseSchema, { signal })).links,
        staleTime: 5 * 60_000,
        retry: 1,
    });

    return data ?? [];
}
