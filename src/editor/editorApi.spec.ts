import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiContractError } from '../core/api/request';
import {
    clearThemeImage,
    createAnnouncement,
    createLink,
    createOAuthProvider,
    deleteAnnouncement,
    deleteInstalledEgg,
    deleteLink,
    deleteOAuthProvider,
    fetchAnnouncementTargets,
    fetchAnnouncements,
    fetchEggCatalog,
    fetchEggImages,
    fetchInstalledEggs,
    fetchLinks,
    fetchLoginGallery,
    fetchOAuthProviders,
    fetchProviderSettings,
    fetchThemeSettings,
    oauthCallbackUrl,
    removeEggImage,
    removeLoginGalleryImage,
    reorderLinks,
    reorderOAuthProviders,
    resetLinks,
    saveProviderSettings,
    saveThemeSettings,
    updateAnnouncement,
    updateLink,
    updateOAuthProvider,
    uploadEggImage,
    uploadLoginGalleryImage,
    uploadThemeImage,
    type AdminLink,
    type AnnouncementData,
    type AnnouncementInput,
    type EggImageData,
    type GalleryImageData,
    type LinkFields,
    type OAuthProviderData,
} from './editorApi';

/*
 * The Theme Editor's requests: method, URL and body of every call, what each one returns, and that
 * a body outside the contract is refused. The egg catalogue has its own spec
 * (editorApi.eggCatalog.spec.ts).
 */

const httpMock = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@pterodactyl/sdk', () => ({
    http: httpMock,
    httpErrorToHuman: (cause: unknown) => (cause instanceof Error ? cause.message : 'An unexpected error occurred.'),
}));

const EXTENSION = '/api/admin/extensions/plasma-theme';
const THEME = '/api/admin/themes/plasma-theme/settings';

const PROVIDER_SETTING = { input: 'site_name', field: 'text', label: 'Site name', value: 'Plasma' };
const THEME_SETTING = { key: 'border_radius', type: 'number', label: 'Radius', default: 12, value: 8 };

const OAUTH: OAuthProviderData = {
    id: 1,
    name: 'Discord',
    provider_key: 'discord',
    provider_type: 'discord',
    icon: 'discord',
    button_colour: '#5865F2',
    client_id: 'client',
    client_secret: '',
    has_client_secret: true,
    redirect_uri: 'https://panel.example/plasma/oauth/discord/callback',
    enabled: true,
    order: 0,
};

const EGG_IMAGE: EggImageData = { id: 5, uuid: 'egg-5', name: 'Paper', tags: ['minecraft'], image: null };

const GALLERY_IMAGE: GalleryImageData = {
    id: '1766793600000-a1b2c3',
    image: '/extension-files/plasma-theme/one.png',
    caption: 'Minecraft',
};

const ANNOUNCEMENT: AnnouncementData = {
    id: 3,
    enabled: true,
    variation: 'split',
    placement: 'above-content',
    type: 'info',
    icon: null,
    title: 'Hi',
    text: null,
    button_label: null,
    button_link: null,
    egg_ids: [1],
    node_ids: null,
    is_permanent: true,
    expires_at: null,
    order: 0,
};

const ANNOUNCEMENT_INPUT: AnnouncementInput = {
    enabled: true,
    variation: 'split',
    placement: 'above-content',
    type: 'info',
    icon: 'bullhorn',
    title: 'Hi',
    text: null,
    button_label: null,
    button_link: null,
    egg_ids: [1],
    node_ids: null,
    is_permanent: true,
    expires_at: null,
};

const TARGETS = {
    nodes: [{ id: 1, name: 'EU', fqdn: 'eu.example.com' }],
    eggs: [{ id: 2, name: 'Paper', tags: ['minecraft'] }],
};

const CHILD_LINK: AdminLink = {
    id: 11,
    type: 'link',
    scope: 'server',
    label: 'Files',
    url: '/server/$id/files',
    icon: 'folder-open',
    new_tab: false,
    enabled: true,
    permission: 'file.*',
    order: 0,
    badge_text: null,
    badge_background: null,
    badge_color: null,
    badge_icon: null,
    children: [],
};
const CATEGORY: AdminLink = { ...CHILD_LINK, id: 1, type: 'dropdown', label: 'Tools', url: '', children: [CHILD_LINK] };

const LINK_FIELDS: LinkFields = {
    type: 'link',
    label: 'Files',
    url: '/files',
    icon: null,
    new_tab: false,
    enabled: true,
    permission: null,
};

interface RequestConfig {
    readonly method?: string;
    readonly url?: string;
    readonly data?: unknown;
    readonly params?: unknown;
    readonly signal?: AbortSignal;
}

function answer(data: unknown): void {
    httpMock.request.mockResolvedValueOnce({ data });
}

function onlyRequest(): RequestConfig {
    expect(httpMock.request).toHaveBeenCalledTimes(1);

    return httpMock.request.mock.calls[0]?.[0] as RequestConfig;
}

beforeEach(() => {
    httpMock.request.mockReset();
});

const READS: readonly (readonly [
    name: string,
    call: (signal?: AbortSignal) => Promise<unknown>,
    url: string,
    body: unknown,
    result: unknown,
])[] = [
    [
        'fetchProviderSettings',
        fetchProviderSettings,
        `${EXTENSION}/settings`,
        { data: { registered: true, schema: [PROVIDER_SETTING] } },
        [PROVIDER_SETTING],
    ],
    ['fetchThemeSettings', fetchThemeSettings, THEME, { data: [{ attributes: THEME_SETTING }] }, [THEME_SETTING]],
    ['fetchOAuthProviders', fetchOAuthProviders, `${EXTENSION}/oauth`, { data: [OAUTH] }, [OAUTH]],
    ['fetchEggImages', fetchEggImages, `${EXTENSION}/egg-images`, { data: [EGG_IMAGE] }, [EGG_IMAGE]],
    [
        'fetchLoginGallery',
        fetchLoginGallery,
        `${EXTENSION}/login-gallery`,
        { data: [GALLERY_IMAGE], max: 24 },
        { images: [GALLERY_IMAGE], max: 24 },
    ],
    ['fetchEggCatalog', fetchEggCatalog, '/api/admin/eggs/catalog', { data: [] }, []],
    [
        'fetchInstalledEggs',
        fetchInstalledEggs,
        '/api/admin/eggs',
        { data: [{ attributes: { id: 7, name: 'Paper', author: 'a@b.c' } }] },
        [{ id: 7, name: 'Paper' }],
    ],
    ['fetchAnnouncements', fetchAnnouncements, `${EXTENSION}/announcements`, { data: [ANNOUNCEMENT] }, [ANNOUNCEMENT]],
    ['fetchAnnouncementTargets', fetchAnnouncementTargets, `${EXTENSION}/announcements/targets`, TARGETS, TARGETS],
    ['fetchLinks', fetchLinks, `${EXTENSION}/links`, { links: [CATEGORY] }, [CATEGORY]],
];

describe('reads', () => {
    test.each(READS)('%s GETs its route and unwraps the answer', async (_name, call, url, body, result) => {
        answer(body);

        await expect(call()).resolves.toEqual(result);

        const request = onlyRequest();
        expect(request).toMatchObject({ method: 'get', url });
        expect(request).not.toHaveProperty('signal');
    });

    test.each(READS)('%s passes the abort signal on', async (_name, call, _url, body) => {
        answer(body);
        const { signal } = new AbortController();

        await call(signal);

        expect(onlyRequest().signal).toBe(signal);
    });

    test.each(READS)('%s refuses a body outside the contract', async (_name, call, url) => {
        answer({ unexpected: true });

        const error = await call().catch((cause: unknown) => cause);

        expect(error).toBeInstanceOf(ApiContractError);
        expect((error as ApiContractError).url).toBe(url);
        expect((error as ApiContractError).issues.length).toBeGreaterThan(0);
    });

    test('asks for up to 100 installed eggs, the page size limit of the Panel', async () => {
        answer({ data: [] });

        await fetchInstalledEggs();

        expect(onlyRequest().params).toEqual({ per_page: 100 });
    });

    test('checks the links inside a category too', async () => {
        answer({ links: [{ ...CATEGORY, children: [{ ...CHILD_LINK, url: 5 }] }] });

        await expect(fetchLinks()).rejects.toBeInstanceOf(ApiContractError);
    });
});

const JSON_WRITES: readonly (readonly [
    name: string,
    call: () => Promise<unknown>,
    method: string,
    url: string,
    sent: unknown,
    body: unknown,
    result: unknown,
])[] = [
    [
        'saveProviderSettings',
        () => saveProviderSettings({ site_name: 'Plasma', show_topbar: true }),
        'patch',
        `${EXTENSION}/settings`,
        { settings: { site_name: 'Plasma', show_topbar: true } },
        { data: { registered: true, schema: [PROVIDER_SETTING] } },
        [PROVIDER_SETTING],
    ],
    [
        'saveThemeSettings',
        () => saveThemeSettings({ border_radius: 8 }),
        'patch',
        THEME,
        { settings: { border_radius: 8 } },
        { data: [{ attributes: THEME_SETTING }] },
        [THEME_SETTING],
    ],
    [
        'createOAuthProvider',
        () => createOAuthProvider({ provider_type: 'discord', client_id: 'c', client_secret: 's', enabled: true }),
        'post',
        `${EXTENSION}/oauth`,
        { provider_type: 'discord', client_id: 'c', client_secret: 's', enabled: true },
        { data: OAUTH },
        OAUTH,
    ],
    [
        'updateOAuthProvider',
        () => updateOAuthProvider(4, { client_id: 'c', enabled: false }),
        'put',
        `${EXTENSION}/oauth/4`,
        { client_id: 'c', enabled: false },
        { data: OAUTH },
        OAUTH,
    ],
    [
        'reorderOAuthProviders',
        () => reorderOAuthProviders([{ id: 1, order: 0 }]),
        'post',
        `${EXTENSION}/oauth/reorder`,
        { providers: [{ id: 1, order: 0 }] },
        { data: [OAUTH] },
        [OAUTH],
    ],
    [
        'createAnnouncement',
        () => createAnnouncement(ANNOUNCEMENT_INPUT),
        'post',
        `${EXTENSION}/announcements`,
        ANNOUNCEMENT_INPUT,
        { data: ANNOUNCEMENT },
        ANNOUNCEMENT,
    ],
    [
        'updateAnnouncement',
        () => updateAnnouncement(3, { enabled: false }),
        'put',
        `${EXTENSION}/announcements/3`,
        { enabled: false },
        { data: ANNOUNCEMENT },
        ANNOUNCEMENT,
    ],
    [
        'deleteAnnouncement',
        () => deleteAnnouncement(3),
        'delete',
        `${EXTENSION}/announcements/3`,
        undefined,
        { ok: true },
        undefined,
    ],
    [
        'createLink',
        () => createLink({ ...LINK_FIELDS, parent_id: null, scope: 'server' }),
        'post',
        `${EXTENSION}/links`,
        { ...LINK_FIELDS, parent_id: null, scope: 'server' },
        { link: CHILD_LINK },
        CHILD_LINK,
    ],
    [
        'updateLink',
        () => updateLink(11, LINK_FIELDS),
        'put',
        `${EXTENSION}/links/11`,
        LINK_FIELDS,
        { link: CHILD_LINK },
        CHILD_LINK,
    ],
    ['deleteLink', () => deleteLink(11), 'delete', `${EXTENSION}/links/11`, undefined, { success: true }, undefined],
    [
        'reorderLinks',
        () => reorderLinks([12, 11], 1),
        'post',
        `${EXTENSION}/links/reorder`,
        { ids: [12, 11], parent_id: 1 },
        { success: true },
        undefined,
    ],
    [
        'resetLinks',
        () => resetLinks('dashboard'),
        'post',
        `${EXTENSION}/links/reset`,
        { scope: 'dashboard' },
        { links: [CATEGORY] },
        [CATEGORY],
    ],
];

describe('writes', () => {
    test.each(JSON_WRITES)(
        '%s sends its request and unwraps the answer',
        async (_name, call, method, url, sent, body, result) => {
            answer(body);

            await expect(call()).resolves.toEqual(result);

            const request = onlyRequest();
            expect(request).toMatchObject({ method, url });
            expect(request.data).toEqual(sent);
        }
    );

    test.each(JSON_WRITES)('%s refuses an answer outside the contract', async (_name, call) => {
        answer({ unexpected: true });

        await expect(call()).rejects.toBeInstanceOf(ApiContractError);
    });

    test.each([
        ['deleteOAuthProvider', () => deleteOAuthProvider(4), `${EXTENSION}/oauth/4`],
        ['deleteInstalledEgg', () => deleteInstalledEgg(7), '/api/admin/eggs/7'],
    ] as const)('%s DELETEs without a body and accepts an empty answer', async (_name, call, url) => {
        answer('');

        await expect(call()).resolves.toBeUndefined();

        const request = onlyRequest();
        expect(request).toMatchObject({ method: 'delete', url });
        expect(request.data).toBeUndefined();
    });

    test('a failed request reaches the caller unchanged', async () => {
        const failure = new Error('403');
        httpMock.request.mockRejectedValueOnce(failure);

        await expect(deleteLink(11)).rejects.toBe(failure);
    });
});

describe('image uploads', () => {
    const file = new File(['png'], 'logo.png', { type: 'image/png' });

    test('uploads a theme image as multipart `file` and returns the fresh settings', async () => {
        answer({ data: [{ attributes: THEME_SETTING }] });

        await expect(uploadThemeImage('logo_dark', file)).resolves.toEqual([THEME_SETTING]);

        const request = onlyRequest();
        expect(request).toMatchObject({ method: 'post', url: `${THEME}/logo_dark/image` });
        expect([...(request.data as FormData).entries()]).toEqual([['file', file]]);
    });

    test('clears a theme image without a body', async () => {
        answer({ data: [] });

        await expect(clearThemeImage('favicon')).resolves.toEqual([]);

        const request = onlyRequest();
        expect(request).toMatchObject({ method: 'delete', url: `${THEME}/favicon/image` });
        expect(request.data).toBeUndefined();
    });

    test('uploads an egg image and returns its URL', async () => {
        answer({ image: '/files/egg.png' });

        await expect(uploadEggImage(5, file)).resolves.toBe('/files/egg.png');

        const request = onlyRequest();
        expect(request).toMatchObject({ method: 'post', url: `${EXTENSION}/egg-images/5` });
        expect([...(request.data as FormData).entries()]).toEqual([['file', file]]);
    });

    test('refuses an upload answer outside the contract, naming the route', async () => {
        answer({ image: 5 });

        const error = await uploadEggImage(5, file).catch((cause: unknown) => cause);

        expect(error).toBeInstanceOf(ApiContractError);
        expect((error as ApiContractError).url).toBe(`${EXTENSION}/egg-images/5`);
    });

    test('removes an egg image', async () => {
        answer({ image: null });

        await expect(removeEggImage(5)).resolves.toBeUndefined();

        expect(onlyRequest()).toMatchObject({ method: 'delete', url: `${EXTENSION}/egg-images/5` });
    });

    test('a removal that leaves an image behind is an error', async () => {
        answer({ image: '/files/egg.png' });

        await expect(removeEggImage(5)).rejects.toBeInstanceOf(ApiContractError);
    });

    test('adds a picture to the sign-in gallery and returns the stored entry', async () => {
        answer({ data: GALLERY_IMAGE });

        await expect(uploadLoginGalleryImage(file)).resolves.toEqual(GALLERY_IMAGE);

        const request = onlyRequest();
        expect(request).toMatchObject({ method: 'post', url: `${EXTENSION}/login-gallery` });
        expect([...(request.data as FormData).entries()]).toEqual([['file', file]]);
    });

    test('removes a gallery picture by its id, escaped into the path', async () => {
        answer({ ok: true });

        await expect(removeLoginGalleryImage('1766793600000-a1b2c3')).resolves.toBeUndefined();

        expect(onlyRequest()).toMatchObject({
            method: 'delete',
            url: `${EXTENSION}/login-gallery/1766793600000-a1b2c3`,
        });
    });

    test('a gallery removal that does not confirm is an error', async () => {
        answer({ ok: false });

        await expect(removeLoginGalleryImage('1766793600000-a1b2c3')).rejects.toBeInstanceOf(ApiContractError);
    });
});

test('the callback URL is absolute and names the provider', () => {
    expect(oauthCallbackUrl('google')).toBe(`${window.location.origin}/plasma/oauth/google/callback`);
});
