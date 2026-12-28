import { http } from '@pterodactyl/sdk';
import { z } from '../core/zod';
import { adminApiPath, adminExtensionSettingsPath, adminThemeSettingsPath } from '../core/api/endpoints';
import { ApiContractError, getJson, sendJson, sendWithoutBody } from '../core/api/request';

/*
 * The Theme Editor's HTTP surface, measured against the Panel v2.0.0 checkout and the local panel:
 *
 *   GET/PATCH  /api/admin/extensions/plasma-theme/settings            provider settings (Panel core)
 *   GET/PATCH  /api/admin/themes/plasma-theme/settings                theme settings (Panel core)
 *   POST/DEL   /api/admin/themes/plasma-theme/settings/{key}/image    theme image upload / clear
 *   GET        /api/admin/eggs/catalog                                official Pterodactyl egg index
 *   POST       /api/admin/eggs/catalog/refresh | /import               refresh cache / import one egg
 *   GET        /api/admin/eggs                                        installed eggs (pagination total)
 *   GET/POST/DELETE /api/admin/extensions/plasma-theme/oauth ...       OAuthProviders controller
 *   GET/POST/DELETE /api/admin/extensions/plasma-theme/egg-images ...  EggImageController
 *   GET/POST/PATCH/DELETE /api/admin/extensions/plasma-theme/login-gallery  LoginGalleryController
 *   GET/POST/PUT/DELETE /api/admin/extensions/plasma-theme/announcements ...
 *   GET/POST/PUT/DELETE /api/admin/extensions/plasma-theme/links ...   + /reorder + /reset
 *
 * Every JSON body is validated with zod before it reaches a component; a malformed body becomes an
 * ApiContractError so the view shows a human message instead of crashing halfway through a render.
 */

// ---- Panel core: provider settings ------------------------------------------------------------

const optionSchema = z.object({
    value: z.union([z.string(), z.number(), z.boolean()]),
    label: z.string(),
});

const providerSettingSchema = z.object({
    input: z.string(),
    label: z.string().optional(),
    help: z.string().nullable().optional(),
    tab: z.string().nullable().optional(),
    field: z.string(),
    options: z.array(optionSchema).optional(),
    value: z.unknown(),
    constraints: z
        .object({
            max_length: z.number().nullable().optional(),
            max_items: z.number().nullable().optional(),
            max_kilobytes: z.number().nullable().optional(),
            accept: z.array(z.string()).optional(),
        })
        .optional(),
    visibility: z.string().optional(),
});

export type ProviderSettingData = z.output<typeof providerSettingSchema>;

const providerSettingsResponseSchema = z.object({
    data: z.object({
        registered: z.boolean(),
        schema: z.array(providerSettingSchema),
    }),
});

/** `settings` is keyed by provider input name and already has numbers converted from their text. */
export type ProviderPayload = Readonly<Record<string, string | number | boolean>>;

export async function fetchProviderSettings(signal?: AbortSignal): Promise<readonly ProviderSettingData[]> {
    const response = await getJson(
        adminExtensionSettingsPath(),
        providerSettingsResponseSchema,
        signal === undefined ? {} : { signal }
    );

    return response.data.schema;
}

export async function saveProviderSettings(settings: ProviderPayload): Promise<readonly ProviderSettingData[]> {
    const response = await sendJson(
        'patch',
        adminExtensionSettingsPath(),
        { settings },
        providerSettingsResponseSchema
    );

    return response.data.schema;
}

// ---- Panel core: theme settings ---------------------------------------------------------------

const themeSettingAttributesSchema = z.object({
    key: z.string(),
    type: z.string(),
    label: z.string(),
    help: z.string().nullable().optional(),
    tab: z.string().nullable().optional(),
    default: z.unknown(),
    value: z.unknown(),
    options: z.array(optionSchema).optional(),
    min: z.number().nullable().optional(),
    max: z.number().nullable().optional(),
    step: z.number().nullable().optional(),
    unit: z.string().nullable().optional(),
    max_length: z.number().nullable().optional(),
    accept: z.array(z.string()).optional(),
    max_kilobytes: z.number().nullable().optional(),
});

export type ThemeSettingData = z.output<typeof themeSettingAttributesSchema>;

const themeSettingsResponseSchema = z.object({
    data: z.array(z.object({ attributes: themeSettingAttributesSchema })),
});

export type ThemePayload = Readonly<Record<string, string | number | boolean>>;

function themeSettingsFrom(data: {
    readonly data: readonly { readonly attributes: ThemeSettingData }[];
}): readonly ThemeSettingData[] {
    return data.data.map((entry) => entry.attributes);
}

export async function fetchThemeSettings(signal?: AbortSignal): Promise<readonly ThemeSettingData[]> {
    const response = await getJson(
        adminThemeSettingsPath(),
        themeSettingsResponseSchema,
        signal === undefined ? {} : { signal }
    );

    return themeSettingsFrom(response);
}

export async function saveThemeSettings(settings: ThemePayload): Promise<readonly ThemeSettingData[]> {
    const response = await sendJson('patch', adminThemeSettingsPath(), { settings }, themeSettingsResponseSchema);

    return themeSettingsFrom(response);
}

async function sendForm<S extends z.ZodType>(
    method: 'post' | 'delete',
    url: string,
    form: FormData | undefined,
    schema: S
): Promise<z.output<S>> {
    const response = await http.request<unknown>({ method, url, data: form });
    const result = schema.safeParse(response.data);

    if (!result.success) throw new ApiContractError(url, result.error.issues);

    return result.data;
}

/** Uploads an immediate theme image (logo, favicon, login panel art) and returns the fresh list. */
export async function uploadThemeImage(setting: string, file: File): Promise<readonly ThemeSettingData[]> {
    const form = new FormData();
    form.append('file', file);
    const response = await sendForm('post', adminThemeSettingsPath(setting), form, themeSettingsResponseSchema);

    return themeSettingsFrom(response);
}

export async function clearThemeImage(setting: string): Promise<readonly ThemeSettingData[]> {
    const response = await sendForm('delete', adminThemeSettingsPath(setting), undefined, themeSettingsResponseSchema);

    return themeSettingsFrom(response);
}

// ---- OAuth providers -------------------------------------------------------------------------

const oauthProviderSchema = z.object({
    id: z.number().int(),
    name: z.string(),
    provider_key: z.string(),
    provider_type: z.string(),
    icon: z.string(),
    button_colour: z.string(),
    client_id: z.string(),
    client_secret: z.string(),
    has_client_secret: z.boolean(),
    redirect_uri: z.string(),
    enabled: z.boolean(),
    order: z.number().int(),
});

export type OAuthProviderData = z.output<typeof oauthProviderSchema>;
export type OAuthProviderType = 'discord' | 'google';

const oauthListResponseSchema = z.object({ data: z.array(oauthProviderSchema) });
const oauthOneResponseSchema = z.object({ data: oauthProviderSchema });

export interface OAuthProviderInput {
    readonly provider_type: OAuthProviderType;
    readonly client_id: string;
    /** Only sent when the administrator typed a new value; a blank secret keeps the stored one. */
    readonly client_secret?: string;
    readonly enabled: boolean;
}

export async function fetchOAuthProviders(signal?: AbortSignal): Promise<readonly OAuthProviderData[]> {
    const response = await getJson(
        adminApiPath('oauth'),
        oauthListResponseSchema,
        signal === undefined ? {} : { signal }
    );

    return response.data;
}

export async function createOAuthProvider(input: OAuthProviderInput): Promise<OAuthProviderData> {
    return (await sendJson('post', adminApiPath('oauth'), input, oauthOneResponseSchema)).data;
}

export async function updateOAuthProvider(
    id: number,
    input: Omit<OAuthProviderInput, 'provider_type'> & { readonly provider_type?: OAuthProviderType }
): Promise<OAuthProviderData> {
    return (await sendJson('put', adminApiPath(`oauth/${id}`), input, oauthOneResponseSchema)).data;
}

export async function deleteOAuthProvider(id: number): Promise<void> {
    await sendWithoutBody('delete', adminApiPath(`oauth/${id}`));
}

export async function reorderOAuthProviders(
    providers: readonly { readonly id: number; readonly order: number }[]
): Promise<readonly OAuthProviderData[]> {
    return (await sendJson('post', adminApiPath('oauth/reorder'), { providers }, oauthListResponseSchema)).data;
}

// ---- Egg card images -------------------------------------------------------------------------

const eggImageSchema = z.object({
    id: z.number().int(),
    uuid: z.string(),
    name: z.string(),
    tags: z.array(z.string()),
    image: z.string().nullable(),
});

export type EggImageData = z.output<typeof eggImageSchema>;

const eggListResponseSchema = z.object({ data: z.array(eggImageSchema) });
const eggImageResponseSchema = z.object({ image: z.string().nullable() });

export async function fetchEggImages(signal?: AbortSignal): Promise<readonly EggImageData[]> {
    const response = await getJson(
        adminApiPath('egg-images'),
        eggListResponseSchema,
        signal === undefined ? {} : { signal }
    );

    return response.data;
}

export async function uploadEggImage(eggId: number, file: File): Promise<string | null> {
    const form = new FormData();
    form.append('file', file);

    return (await sendForm('post', adminApiPath(`egg-images/${eggId}`), form, eggImageResponseSchema)).image;
}

export async function removeEggImage(eggId: number): Promise<void> {
    const response = await sendForm('delete', adminApiPath(`egg-images/${eggId}`), undefined, eggImageResponseSchema);
    if (response.image !== null) throw new ApiContractError(adminApiPath(`egg-images/${eggId}`), []);
}

// ---- Sign-in gallery -------------------------------------------------------------------------

const galleryImageSchema = z.object({
    id: z.string().min(1),
    image: z.string().min(1),
    /** The name drawn over the card on the sign-in page; empty when the picture has none. */
    caption: z.string(),
});

export type GalleryImageData = z.output<typeof galleryImageSchema>;

const galleryListResponseSchema = z.object({
    data: z.array(galleryImageSchema),
    max: z.number().int().positive(),
});

const galleryOneResponseSchema = z.object({ data: galleryImageSchema });
const galleryRemovedResponseSchema = z.object({ ok: z.literal(true) });

export interface LoginGalleryData {
    readonly images: readonly GalleryImageData[];
    /** How many pictures the panel keeps; the picker stops offering uploads at this count. */
    readonly max: number;
}

/** The pictures of the sign-in panel, oldest upload first. */
export async function fetchLoginGallery(signal?: AbortSignal): Promise<LoginGalleryData> {
    const response = await getJson(
        adminApiPath('login-gallery'),
        galleryListResponseSchema,
        signal === undefined ? {} : { signal }
    );

    return { images: response.data, max: response.max };
}

export async function uploadLoginGalleryImage(file: File): Promise<GalleryImageData> {
    const form = new FormData();
    form.append('file', file);

    return (await sendForm('post', adminApiPath('login-gallery'), form, galleryOneResponseSchema)).data;
}

/** Names a stored picture; an empty caption takes its name away. */
export async function renameLoginGalleryImage(id: string, caption: string): Promise<GalleryImageData> {
    const response = await sendJson(
        'patch',
        adminApiPath(`login-gallery/${encodeURIComponent(id)}`),
        { caption },
        galleryOneResponseSchema
    );

    return response.data;
}

export async function removeLoginGalleryImage(id: string): Promise<void> {
    await sendForm(
        'delete',
        adminApiPath(`login-gallery/${encodeURIComponent(id)}`),
        undefined,
        galleryRemovedResponseSchema
    );
}

// ---- Egg catalogue (Panel core) --------------------------------------------------------------

const eggCatalogEntrySchema = z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    category: z.string(),
    source_url: z.string(),
});

export type EggCatalogEntryData = z.output<typeof eggCatalogEntrySchema>;

const eggCatalogResponseSchema = z.object({ data: z.array(eggCatalogEntrySchema) });

/** The official Pterodactyl egg index; the Panel caches it for an hour. */
export async function fetchEggCatalog(signal?: AbortSignal): Promise<readonly EggCatalogEntryData[]> {
    const response = await getJson(
        '/api/admin/eggs/catalog',
        eggCatalogResponseSchema,
        signal === undefined ? {} : { signal }
    );

    return response.data;
}

/** Clears the Panel's cache; the next `fetchEggCatalog` downloads the current index. */
export async function refreshEggCatalog(): Promise<void> {
    await sendWithoutBody('post', '/api/admin/eggs/catalog/refresh');
}

const importedCatalogEggSchema = z.object({
    attributes: z.object({ id: z.number().int(), name: z.string() }),
});

export interface ImportedCatalogEgg {
    readonly id: number;
    readonly name: string;
}

/** Downloads one catalogue egg definition and imports it, variables included. */
export async function importCatalogEgg(catalogId: string): Promise<ImportedCatalogEgg> {
    const response = await sendJson(
        'post',
        '/api/admin/eggs/catalog/import',
        { catalog_id: catalogId },
        importedCatalogEggSchema
    );

    return { id: response.attributes.id, name: response.attributes.name };
}

const installedEggListSchema = z.object({
    data: z.array(z.object({ attributes: z.object({ id: z.number().int(), name: z.string() }) })),
});

export interface InstalledEgg {
    readonly id: number;
    readonly name: string;
}

/** The eggs installed in the Panel (id + name): the "Installed" state of the catalogue cards. */
export async function fetchInstalledEggs(signal?: AbortSignal): Promise<readonly InstalledEgg[]> {
    const response = await getJson('/api/admin/eggs', installedEggListSchema, {
        params: { per_page: 100 },
        ...(signal === undefined ? {} : { signal }),
    });

    return response.data.map((entry) => ({ id: entry.attributes.id, name: entry.attributes.name }));
}

/** Deletes an installed egg from the Panel. */
export async function deleteInstalledEgg(eggId: number): Promise<void> {
    await sendWithoutBody('delete', `/api/admin/eggs/${eggId}`);
}

// ---- Announcements ---------------------------------------------------------------------------

const announcementSchema = z.object({
    id: z.number().int(),
    enabled: z.boolean(),
    variation: z.string(),
    placement: z.string(),
    type: z.string(),
    icon: z.string().nullable(),
    title: z.string().nullable(),
    text: z.string().nullable(),
    button_label: z.string().nullable(),
    button_link: z.string().nullable(),
    egg_ids: z.array(z.number().int()).nullable(),
    node_ids: z.array(z.number().int()).nullable(),
    is_permanent: z.boolean(),
    expires_at: z.string().nullable(),
    order: z.number().int(),
    created_at: z.string().nullable().optional(),
    updated_at: z.string().nullable().optional(),
});

export type AnnouncementData = z.output<typeof announcementSchema>;

const announcementListResponseSchema = z.object({ data: z.array(announcementSchema) });
const announcementOneResponseSchema = z.object({ data: announcementSchema });
const announcementDeleteResponseSchema = z.object({ ok: z.boolean() });

const announcementTargetsSchema = z.object({
    nodes: z.array(z.object({ id: z.number().int(), name: z.string(), fqdn: z.string() })),
    eggs: z.array(z.object({ id: z.number().int(), name: z.string(), tags: z.array(z.string()) })),
});

export type AnnouncementTargetsData = z.output<typeof announcementTargetsSchema>;

export interface AnnouncementInput {
    readonly enabled: boolean;
    readonly variation: string;
    readonly placement: string;
    readonly type: string;
    readonly icon: string;
    readonly title: string | null;
    readonly text: string | null;
    readonly button_label: string | null;
    readonly button_link: string | null;
    readonly egg_ids: readonly number[] | null;
    readonly node_ids: readonly number[] | null;
    readonly is_permanent: boolean;
    readonly expires_at: string | null;
}

export async function fetchAnnouncements(signal?: AbortSignal): Promise<readonly AnnouncementData[]> {
    const response = await getJson(
        adminApiPath('announcements'),
        announcementListResponseSchema,
        signal === undefined ? {} : { signal }
    );

    return response.data;
}

export async function fetchAnnouncementTargets(signal?: AbortSignal): Promise<AnnouncementTargetsData> {
    return getJson(
        adminApiPath('announcements/targets'),
        announcementTargetsSchema,
        signal === undefined ? {} : { signal }
    );
}

export async function createAnnouncement(input: AnnouncementInput): Promise<AnnouncementData> {
    return (await sendJson('post', adminApiPath('announcements'), input, announcementOneResponseSchema)).data;
}

export async function updateAnnouncement(id: number, input: Partial<AnnouncementInput>): Promise<AnnouncementData> {
    return (await sendJson('put', adminApiPath(`announcements/${id}`), input, announcementOneResponseSchema)).data;
}

export async function deleteAnnouncement(id: number): Promise<void> {
    await sendJson('delete', adminApiPath(`announcements/${id}`), undefined, announcementDeleteResponseSchema);
}

// ---- Navigation links ------------------------------------------------------------------------

export const LINK_SCOPES = ['always', 'dashboard', 'account', 'server'] as const;
export type LinkScope = (typeof LINK_SCOPES)[number];
export const RESETTABLE_LINK_SCOPES = ['server', 'dashboard', 'account'] as const;
export type ResettableLinkScope = (typeof RESETTABLE_LINK_SCOPES)[number];

export interface AdminLink {
    readonly id: number;
    readonly type: string;
    readonly scope: string;
    readonly label: string;
    readonly url: string;
    readonly icon: string | null;
    readonly new_tab: boolean;
    readonly enabled: boolean;
    readonly permission: string | null;
    readonly order: number;
    readonly badge_text: string | null;
    readonly badge_background: string | null;
    readonly badge_color: string | null;
    readonly badge_icon: string | null;
    readonly children: readonly AdminLink[];
}

export const adminLinkSchema: z.ZodType<AdminLink> = z.object({
    id: z.number().int(),
    type: z.string(),
    scope: z.string(),
    label: z.string(),
    url: z.string(),
    icon: z.string().nullable(),
    new_tab: z.boolean(),
    enabled: z.boolean(),
    permission: z.string().nullable(),
    order: z.number(),
    badge_text: z.string().nullable(),
    badge_background: z.string().nullable(),
    badge_color: z.string().nullable(),
    badge_icon: z.string().nullable(),
    children: z.array(z.lazy(() => adminLinkSchema)),
});

const linkListResponseSchema = z.object({ links: z.array(adminLinkSchema) });
const linkOneResponseSchema = z.object({ link: adminLinkSchema });
const linkSuccessResponseSchema = z.object({ success: z.boolean() });

export interface LinkFields {
    readonly type: 'link' | 'dropdown';
    readonly label: string;
    readonly url: string;
    readonly icon: string | null;
    readonly new_tab: boolean;
    readonly enabled: boolean;
    readonly permission: string | null;
}

export interface CreateLinkInput extends LinkFields {
    /** A new entry is always top level. */
    readonly parent_id: null;
    readonly scope: LinkScope;
}

export interface CreateChildLinkInput extends LinkFields {
    readonly parent_id: number;
}

export type LinkInput = LinkFields;

export async function fetchLinks(signal?: AbortSignal): Promise<readonly AdminLink[]> {
    const response = await getJson(
        adminApiPath('links'),
        linkListResponseSchema,
        signal === undefined ? {} : { signal }
    );

    return response.links;
}

export async function createLink(input: CreateLinkInput | CreateChildLinkInput): Promise<AdminLink> {
    return (await sendJson('post', adminApiPath('links'), input, linkOneResponseSchema)).link;
}

export async function updateLink(id: number, input: LinkInput): Promise<AdminLink> {
    return (await sendJson('put', adminApiPath(`links/${id}`), input, linkOneResponseSchema)).link;
}

export async function deleteLink(id: number): Promise<void> {
    await sendJson('delete', adminApiPath(`links/${id}`), undefined, linkSuccessResponseSchema);
}

export async function reorderLinks(ids: readonly number[], parentId: number | null): Promise<void> {
    await sendJson('post', adminApiPath('links/reorder'), { ids, parent_id: parentId }, linkSuccessResponseSchema);
}

export async function resetLinks(scope: ResettableLinkScope): Promise<readonly AdminLink[]> {
    return (await sendJson('post', adminApiPath('links/reset'), { scope }, linkListResponseSchema)).links;
}

/** The callback URL to register at a provider; the API sends the same absolute URL per provider. */
export function oauthCallbackUrl(providerKey: string): string {
    return `${window.location.origin}/plasma/oauth/${providerKey}/callback`;
}
