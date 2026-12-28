import { expect, test } from '@playwright/test';
import { authenticatedCsrfToken } from './support/session';

/*
 * Integration contract tests against a real Pterodactyl Panel with the plasma-theme package
 * installed: the Panel reports the extension enabled and the theme active, serves its settings,
 * links and announcement endpoints, and a theme announcement round-trips through them.
 */

const TIMEOUT = { timeout: 20_000 };

test.describe('theme <-> panel integration', () => {
    test('the panel reports plasma-theme installed, enabled and active', async ({ request }) => {
        const extensions = (await (await request.get('/api/admin/extensions')).json()) as {
            data: { id: string; name: string; version: string; enabled?: boolean; state?: string }[];
        };
        const theme = extensions.data.find((entry) => entry.id === 'plasma-theme');
        expect(theme, 'plasma-theme in /api/admin/extensions').toBeDefined();
        expect(theme?.name).toBe('Plasma');
        expect(theme?.version).toBe('1.0.0');
        expect(theme?.enabled ?? theme?.state === 'enabled').toBe(true);

        const themes = (await (await request.get('/api/admin/themes')).json()) as {
            data: { attributes: { id: string; enabled: boolean; active: boolean } }[];
        };
        const active = themes.data.find((entry) => entry.attributes.id === 'plasma-theme');
        expect(active, 'plasma-theme in /api/admin/themes').toBeDefined();
        expect(active?.attributes.enabled).toBe(true);
        expect(active?.attributes.active).toBe(true);
    });

    test('the theme settings endpoint serves every manifest setting with its value', async ({ request }) => {
        const response = await request.get('/api/admin/themes/plasma-theme/settings', TIMEOUT);
        expect(response.status()).toBe(200);
        const body = (await response.json()) as {
            data: { attributes: { key: string; type: string; default: unknown; value: unknown } }[];
        };

        expect(body.data.length).toBeGreaterThan(40);
        const keys = body.data.map((entry) => entry.attributes.key);
        expect(new Set(keys).size).toBe(keys.length);
        for (const key of [
            'dark_primary',
            'light_primary',
            'border_radius',
            'font_family',
            'shell_style',
            'seo_indexing',
        ]) {
            expect(keys, `setting ${key}`).toContain(key);
        }
        const primary = body.data.find((entry) => entry.attributes.key === 'dark_primary');
        expect(typeof primary?.attributes.value).toBe('string');
        expect(String(primary?.attributes.value)).toMatch(/^#[0-9a-f]{6}$/i);
    });

    test('the provider settings endpoint is registered and serves the editable schema', async ({ request }) => {
        const response = await request.get('/api/admin/extensions/plasma-theme/settings', TIMEOUT);
        expect(response.status()).toBe(200);
        const body = (await response.json()) as {
            data: { registered: boolean; schema: { input: string; field: string; value: unknown }[] };
        };

        expect(body.data.registered).toBe(true);
        const inputs = body.data.schema.map((entry) => entry.input);
        expect(inputs).toContain('site_name');
        expect(inputs).toContain('show_topbar');
        // Secrets are declared as password inputs; the stored value is never returned, only a mask
        // (or null when no value is stored). Submitting the mask or an empty value keeps the secret.
        const secretInput = body.data.schema.find((entry) => entry.input === 'billing_api_key');
        expect(secretInput?.field).toBe('password');
        expect([null, '********']).toContain(secretInput?.value);
    });

    test('the navigation links endpoint returns the seeded link tree', async ({ request }) => {
        const response = await request.get('/api/admin/extensions/plasma-theme/links', TIMEOUT);
        expect(response.status()).toBe(200);
        const body = (await response.json()) as { links: { id: number; label: string; scope: string }[] };

        expect(Array.isArray(body.links)).toBe(true);
        expect(body.links.length).toBeGreaterThan(0);
        expect(body.links.map((link) => link.scope)).toContain('dashboard');
    });

    test('an announcement created through the theme API round-trips, is listed and can be deleted', async ({
        request,
    }) => {
        const token = await authenticatedCsrfToken(request);
        const headers = { 'X-CSRF-TOKEN': token, Accept: 'application/json' };
        const title = `QA integration ${Date.now()}`;

        const created = await request.post('/api/admin/extensions/plasma-theme/announcements', {
            headers,
            data: {
                enabled: true,
                variation: 'split',
                placement: 'above-content',
                type: 'info',
                icon: 'info',
                title,
                text: 'Temporary announcement created by the integration suite.',
                button_label: null,
                button_link: null,
                egg_ids: null,
                node_ids: null,
                is_permanent: true,
                expires_at: null,
            },
        });
        expect(created.status(), 'POST announcement').toBe(201);
        const announcement = ((await created.json()) as { data: { id: number; title: string } }).data;
        expect(announcement.title).toBe(title);

        const listed = (await (await request.get('/api/admin/extensions/plasma-theme/announcements')).json()) as {
            data: { id: number; title: string }[];
        };
        expect(listed.data.some((entry) => entry.id === announcement.id)).toBe(true);

        const deleted = await request.delete(`/api/admin/extensions/plasma-theme/announcements/${announcement.id}`, {
            headers: { 'X-CSRF-TOKEN': token, Accept: 'application/json' },
        });
        expect(deleted.status()).toBe(200);

        const after = (await (await request.get('/api/admin/extensions/plasma-theme/announcements')).json()) as {
            data: { id: number }[];
        };
        expect(after.data.some((entry) => entry.id === announcement.id)).toBe(false);
    });

    test('art uploaded to the sign-in gallery reaches the public login page, and removing it takes it back out', async ({
        request,
        browser,
    }) => {
        const endpoint = '/api/admin/extensions/plasma-theme/login-gallery';
        const headers = { 'X-CSRF-TOKEN': await authenticatedCsrfToken(request), Accept: 'application/json' };
        const uploaded = await request.post(endpoint, {
            headers,
            multipart: {
                caption: 'Minecraft',
                file: {
                    name: 'gallery.png',
                    mimeType: 'image/png',
                    buffer: Buffer.from(
                        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
                        'base64'
                    ),
                },
            },
        });
        expect(uploaded.status(), 'POST gallery image').toBe(201);
        const entry = ((await uploaded.json()) as { data: { id: string; image: string; caption: string } }).data;

        try {
            expect(entry.id).toMatch(/^[0-9]{13}-[a-f0-9]{6}$/);
            expect(entry.caption).toBe('Minecraft');
            const stored = await request.get(entry.image);
            expect(stored.status(), 'GET the stored picture').toBe(200);
            expect(stored.headers()['content-type']).toContain('image/png');

            // The login page is public: a visitor with no session sees the uploaded art.
            const anonymous = await browser.newContext({ storageState: { cookies: [], origins: [] } });
            try {
                const page = await anonymous.newPage();
                const gallery = (await (await page.request.get('/plasma/gallery')).json()) as {
                    data: { id: string; name: string | null; image: string }[];
                };
                expect(gallery.data).toContainEqual({ id: entry.id, name: 'Minecraft', image: entry.image });

                await page.goto('/auth/login');
                await expect(page.locator(`[data-plasma-poster="${entry.id}"]`).first()).toBeAttached(TIMEOUT);
                await expect(page.locator('[data-plasma-marquee] img').first()).toHaveAttribute('src', entry.image);
                await expect(page.locator('[data-plasma-marquee]').getByText('Minecraft').first()).toBeAttached(
                    TIMEOUT
                );
            } finally {
                await anonymous.close();
            }
        } finally {
            const removed = await request.delete(`${endpoint}/${entry.id}`, { headers });
            expect(removed.status(), 'DELETE gallery image').toBe(200);
        }

        const after = (await (await request.get(endpoint)).json()) as { data: { id: string }[] };
        expect(after.data.some((image) => image.id === entry.id)).toBe(false);
    });

    test('an uploaded egg image reaches the browser: the web server hands /extension-files to the panel', async ({
        request,
    }) => {
        const endpoint = '/api/admin/extensions/plasma-theme/egg-images';
        const headers = { 'X-CSRF-TOKEN': await authenticatedCsrfToken(request), Accept: 'application/json' };
        const eggs = (await (await request.get(endpoint)).json()) as { data: { id: number; image: string | null }[] };
        const egg = eggs.data.find((entry) => entry.image === null);
        if (egg === undefined) throw new Error('Every egg already has an image; none is free for this test.');

        const uploaded = await request.post(`${endpoint}/${egg.id}`, {
            headers,
            multipart: {
                file: {
                    name: 'pixel.png',
                    mimeType: 'image/png',
                    buffer: Buffer.from(
                        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
                        'base64'
                    ),
                },
            },
        });
        try {
            expect(uploaded.status(), 'POST egg image').toBe(200);
            const image = await request.get(((await uploaded.json()) as { image: string }).image);
            expect(image.status(), 'GET the stored image').toBe(200);
            expect(image.headers()['content-type']).toContain('image/png');
        } finally {
            await request.delete(`${endpoint}/${egg.id}`, { headers });
        }
    });
});
