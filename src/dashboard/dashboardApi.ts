import { z } from '../core/zod';
import { useQuery } from '@tanstack/react-query';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import { clientApiPath } from '../core/api/endpoints';
import { getJson, sendJson, sendWithoutBody } from '../core/api/request';
import { eggUuidOf } from './eggImage';
import type { FolderServerRef, ServerFolder } from './folderTree';

/*
 * HTTP access for the dashboard: the extension's folder API and egg-image map, plus one supplementary
 * read of the current server page with `include=egg` (ServerResource.php:37-46,107-158) so cards can
 * draw egg artwork. The page model itself comes from `dashboard.serverList`; this read only enriches
 * the displayed rows and never gates them.
 */

const folderServerSchema: z.ZodType<FolderServerRef> = z.object({
    id: z.number().int(),
    uuid: z.string(),
    name: z.string(),
    sort_order: z.number().int(),
});

export const folderSchema: z.ZodType<ServerFolder> = z.lazy(() =>
    z.object({
        id: z.number().int(),
        parent_id: z.number().int().nullable(),
        name: z.string(),
        slug: z.string().nullable(),
        color: z.string(),
        sort_order: z.number().int(),
        children: z.array(folderSchema),
        servers: z.array(folderServerSchema),
        server_count: z.number().int(),
    })
);

const folderListSchema = z.object({
    data: z.array(folderSchema),
    server_ids_in_folders: z.array(z.number().int()),
});

const folderEnvelopeSchema = z.object({ data: folderSchema });
const successSchema = z.object({ success: z.boolean() });
const eggImagesSchema = z.object({ data: z.record(z.string(), z.string()) });

const paginationSchema = z.object({
    total: z.number().int(),
    count: z.number().int(),
    per_page: z.number().int(),
    current_page: z.number().int(),
    total_pages: z.number().int(),
});

const allocationSchema = z
    .object({
        attributes: z
            .object({
                is_default: z.boolean(),
                ip: z.string(),
                ip_alias: z.string().nullable().optional(),
                port: z.number(),
            })
            .passthrough(),
    })
    .passthrough();

const serverShapeSchema = z
    .object({
        attributes: z
            .object({
                identifier: z.string(),
                uuid: z.string(),
                internal_id: z.number(),
                name: z.string(),
                description: z.string().nullable(),
                server_owner: z.boolean(),
                node: z.string(),
                status: z
                    .enum(['installing', 'install_failed', 'reinstall_failed', 'suspended', 'restoring_backup'])
                    .nullable(),
                is_node_under_maintenance: z.boolean(),
                is_transferring: z.boolean(),
                egg_tags: z.array(z.string()),
                limits: z.object({ cpu: z.number(), memory: z.number(), disk: z.number() }).passthrough(),
                relationships: z
                    .object({
                        allocations: z
                            .object({ data: z.array(allocationSchema) })
                            .passthrough()
                            .optional(),
                        egg: z
                            .object({ attributes: z.object({ uuid: z.string() }).passthrough() })
                            .passthrough()
                            .optional(),
                    })
                    .passthrough()
                    .optional(),
            })
            .passthrough(),
        meta: z
            .object({
                is_server_owner: z.boolean().optional(),
                user_permissions: z.array(z.string()).optional(),
            })
            .passthrough()
            .optional(),
    })
    .passthrough();

/**
 * A server resource validated by its runtime shape and typed as the SDK `Server` the view takes.
 * `z.custom` keeps this a runtime check: nothing is asserted without the guard passing first.
 */
export const serverResourceSchema: z.ZodType<Server> = z.custom<Server>(
    (value) => serverShapeSchema.safeParse(value).success
);

export const serverListResponseSchema = z.object({
    data: z.array(serverResourceSchema),
    meta: z.object({ pagination: paginationSchema }).passthrough(),
});

export const dashboardQueryKeys = {
    pageEggServers: (page: number) => ['plasma', 'dashboard-egg-servers', page] as const,
    folders: () => ['plasma', 'folders'] as const,
    eggImages: () => ['plasma', 'egg-images'] as const,
};

/**
 * The same page the list model shows, with the optional egg relationship included. The panel's
 * default includes (allocations, variables) stay; `page` mirrors the model's pagination.
 */
export async function fetchPageEggServers(page: number): Promise<ReadonlyMap<string, Server>> {
    const params: Record<string, string | number | boolean> = { page, include: 'egg' };
    const response = await getJson('/api/client', serverListResponseSchema, { params });

    return new Map(response.data.map((server) => [server.attributes.uuid, server]));
}

export interface FolderList {
    readonly data: readonly ServerFolder[];
    readonly serverIdsInFolders: readonly number[];
}

export async function getFolders(): Promise<FolderList> {
    const response = await getJson(clientApiPath('folders'), folderListSchema);

    return { data: response.data, serverIdsInFolders: response.server_ids_in_folders };
}

export interface CreateFolderInput {
    readonly name: string;
    readonly slug?: string | null;
    readonly color: string;
    readonly parent_id?: number | null;
}

export interface UpdateFolderInput {
    readonly name?: string;
    readonly slug?: string | null;
    readonly color?: string;
    readonly parent_id?: number | null;
}

export async function createFolder(input: CreateFolderInput): Promise<ServerFolder> {
    const response = await sendJson('post', clientApiPath('folders'), input, folderEnvelopeSchema);

    return response.data;
}

export async function updateFolder(id: number, input: UpdateFolderInput): Promise<ServerFolder> {
    const response = await sendJson('put', clientApiPath(`folders/${id}`), input, folderEnvelopeSchema);

    return response.data;
}

export async function deleteFolder(id: number): Promise<void> {
    await sendWithoutBody('delete', clientApiPath(`folders/${id}`));
}

export async function addServerToFolder(folderId: number, serverId: number): Promise<void> {
    await sendJson('post', clientApiPath(`folders/${folderId}/servers`), { server_id: serverId }, successSchema);
}

export async function removeServerFromFolder(folderId: number, serverId: number): Promise<void> {
    await sendWithoutBody('delete', clientApiPath(`folders/${folderId}/servers/${serverId}`));
}

export async function getEggImages(): Promise<Readonly<Record<string, string>>> {
    const response = await getJson(clientApiPath('egg-images'), eggImagesSchema);

    return response.data;
}

/** Supplementary egg-included servers of the current page; disabled until artwork can be drawn. */
export function usePageEggServers(page: number, enabled: boolean) {
    return useQuery({
        queryKey: dashboardQueryKeys.pageEggServers(page),
        queryFn: () => fetchPageEggServers(page),
        enabled,
        staleTime: 15_000,
        retry: false,
    });
}

export function useFolders(enabled = true) {
    return useQuery({
        queryKey: dashboardQueryKeys.folders(),
        queryFn: getFolders,
        enabled,
        staleTime: 15_000,
        retry: false,
    });
}

export function useEggImages(enabled = true) {
    return useQuery({
        queryKey: dashboardQueryKeys.eggImages(),
        queryFn: getEggImages,
        enabled,
        staleTime: 300_000,
        retry: false,
    });
}

/**
 * The egg artwork of one server page (server_page_background = egg). The client server payload
 * carries no egg relationship, so the page asks the client list with include=egg and matches its
 * own uuid. Returns null when the server or its egg has no artwork.
 */
export function useServerEggArtwork(serverUuid: string, enabled = true): string | null {
    const images = useEggImages(enabled);
    const egg = useQuery({
        queryKey: ['plasma', 'server-egg', serverUuid] as const,
        queryFn: async (): Promise<string | null> => {
            const response = await getJson('/api/client', serverListResponseSchema, {
                params: { include: 'egg', per_page: 100 },
            });
            const match = response.data.find((server) => server.attributes.uuid === serverUuid);

            return match === undefined ? null : eggUuidOf(match);
        },
        enabled,
        staleTime: 300_000,
        retry: false,
    });

    const eggUuid = egg.data ?? null;

    return eggUuid === null ? null : (images.data?.[eggUuid] ?? null);
}

/** For tests and callers that build a server with an egg include or allocations the SDK type omits. */
export function parseServerResource(value: unknown): Server {
    return serverResourceSchema.parse(value);
}
