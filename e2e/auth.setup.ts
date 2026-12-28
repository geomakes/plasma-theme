import { expect, test as setup } from '@playwright/test';
import { adminCredentials, loginViaApi } from './support/session';

/*
 * Runs once before the chromium project: signs in through the panel API and saves the cookies as
 * the shared storage state. The panel throttles POST /auth/login to 10 requests per minute per IP,
 * so the authenticated specs must reuse this single session instead of logging in again per test.
 */
const AUTH_FILE = 'e2e/.auth/admin.json';

setup('authenticate the admin session', async ({ request }) => {
    await loginViaApi(request);
    const account = await request.get('/api/client/account', { headers: { Accept: 'application/json' } });
    expect(account.status(), 'session works after the API login').toBe(200);
    expect(((await account.json()) as { attributes?: { username?: string } }).attributes?.username).toBe(
        adminCredentials().user
    );

    await request.storageState({ path: AUTH_FILE });
});
