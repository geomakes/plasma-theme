import { expect, test } from '@playwright/test';
import { adminCredentials, authenticatedCsrfToken, csrfToken, isolatedSession, loginViaApi } from './support/session';

/*
 * Dynamic security checks against the deployed panel (request level):
 * authentication guards, CSRF on the JSON API, cookie flags, session rotation, header hardening,
 * information disclosure and user enumeration.
 */

const JSON_HEADERS = { Accept: 'application/json' };

test.describe('security: anonymous surface', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('anonymous API requests are rejected with 401 JSON, not redirected to the login HTML', async ({ request }) => {
        for (const path of [
            '/api/client/account',
            '/api/admin/servers',
            '/api/admin/extensions',
            '/api/admin/themes',
        ]) {
            const response = await request.get(path, { headers: JSON_HEADERS });
            expect(response.status(), `GET ${path}`).toBe(401);
            expect(response.headers()['content-type'], `content-type for ${path}`).toContain('application/json');
            const body = (await response.json()) as { errors?: { code?: string }[] };
            expect(body.errors?.[0]?.code, `error code for ${path}`).toBe('AuthenticationException');
        }
    });

    test('the SPA fallback never serves raw source files', async ({ request }) => {
        for (const path of ['/.env', '/vendor/autoload.php', '/storage/logs/laravel.log', '/composer.json']) {
            const response = await request.get(path, { headers: { Accept: 'text/html' } });
            const body = await response.text();

            expect(body, path).not.toMatch(/APP_KEY=|DB_PASSWORD|<\?php/);
            if (response.status() === 200)
                expect(body.startsWith('<!DOCTYPE html>'), `SPA fallback for ${path}`).toBe(true);
        }
    });

    test('POST /auth/login without the CSRF token is rejected with 419', async ({ request }) => {
        await csrfToken(request);
        const response = await request.post('/auth/login', {
            headers: { ...JSON_HEADERS, 'Content-Type': 'application/json' },
            data: { user: adminCredentials().user, password: 'irrelevant' },
            failOnStatusCode: false,
        });

        expect(response.status()).toBe(419);
        expect(JSON.stringify(await response.json())).toContain('CSRF token mismatch');
    });

    test('the login response sets the session cookie HttpOnly + SameSite=Lax and rotates a fresh id', async ({
        request,
    }) => {
        await csrfToken(request);
        const before = (await request.storageState()).cookies.find((cookie) => cookie.name === 'pterodactyl_session');
        expect(before, 'session cookie after GET /auth/login').toBeDefined();

        await loginViaApi(request);
        const cookies = (await request.storageState()).cookies;
        const session = cookies.find((cookie) => cookie.name === 'pterodactyl_session');
        expect(session, 'session cookie after login').toBeDefined();
        expect(session?.httpOnly).toBe(true);
        expect(session?.sameSite).toBe('Lax');
        expect(session?.value, 'session id must rotate on login (fixation defence)').not.toBe(before?.value);

        const xsrf = cookies.find((cookie) => cookie.name === 'XSRF-TOKEN');
        expect(xsrf).toBeDefined();
        expect(xsrf?.httpOnly).toBe(false);
    });

    test('the HTML responses carry the anti-framing, nosniff and referrer headers', async ({ request }) => {
        const response = await request.get('/auth/login');
        const headers = response.headers();

        expect(headers['x-frame-options']).toBe('DENY');
        expect(headers['x-content-type-options']).toBe('nosniff');
        expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
        expect(headers['cache-control']).toContain('no-cache');
        expect(headers['cache-control']).toContain('private');
    });

    test('failed logins do not reveal whether the account exists', async ({ request }) => {
        const credentials = adminCredentials();
        const attempt = async (user: string, password: string) => {
            const token = await csrfToken(request);
            const response = await request.post('/auth/login', {
                headers: { ...JSON_HEADERS, 'X-CSRF-TOKEN': token },
                data: { user, password },
            });
            expect(response.status()).toBe(400);
            const body = (await response.json()) as { errors?: { code?: string; status?: string; detail?: string }[] };
            // Compare the user-facing error only: in APP_DEBUG the debug trace differs by code path.
            return JSON.stringify((body.errors ?? []).map((error) => [error.code, error.status, error.detail]));
        };

        const existing = await attempt(credentials.user, 'wrong-password-qa');
        const unknown = await attempt('qa-user-that-does-not-exist@example.invalid', 'wrong-password-qa');

        expect(existing).toBe(unknown);
        expect(existing).toContain('No account matching those credentials could be found.');
    });
});

test.describe('security: authenticated API', () => {
    test('a JSON API mutation without the CSRF token is rejected with 419 once logged in', async ({ request }) => {
        const response = await request.post('/api/admin/extensions/plasma-theme/announcements', {
            headers: JSON_HEADERS,
            data: {
                enabled: true,
                variation: 'split',
                placement: 'above-content',
                type: 'info',
                icon: 'info',
                title: 'must not be created',
                text: 'csrf',
                button_label: null,
                button_link: null,
                egg_ids: null,
                node_ids: null,
                is_permanent: true,
                expires_at: null,
            },
        });

        expect(response.status()).toBe(419);
        expect(JSON.stringify(await response.json())).toContain('CSRF token mismatch');

        const list = await request.get('/api/admin/extensions/plasma-theme/announcements', { headers: JSON_HEADERS });
        expect(await list.text()).not.toContain('must not be created');
    });

    test('logout is protected by CSRF and destroys the session', async () => {
        // Own session: logging out the shared one would invalidate the state for every later spec.
        const context = await isolatedSession();
        try {
            await loginViaApi(context);
            const token = await authenticatedCsrfToken(context);

            const forbidden = await context.post('/auth/logout', { headers: JSON_HEADERS });
            expect(forbidden.status()).toBe(419);

            const logout = await context.post('/auth/logout', { headers: { ...JSON_HEADERS, 'X-CSRF-TOKEN': token } });
            expect([200, 204]).toContain(logout.status());

            const account = await context.get('/api/client/account', { headers: JSON_HEADERS });
            expect(account.status()).toBe(401);
        } finally {
            await context.dispose();
        }
    });
});
