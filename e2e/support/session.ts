import { readFileSync } from 'node:fs';
import { expect, request as playwrightRequest, type APIRequestContext, type Page } from '@playwright/test';

export interface AdminCredentials {
    readonly user: string;
    readonly password: string;
}

const CREDENTIAL_LINES = (text: string): Record<string, string> =>
    Object.fromEntries(
        text
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line.includes('=') && !line.startsWith('#'))
            .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
    );

/** Reads the demo admin credentials from the environment or from the credentials file. */
export function adminCredentials(): AdminCredentials {
    if (process.env.E2E_USER !== undefined && process.env.E2E_PASSWORD !== undefined) {
        return { user: process.env.E2E_USER, password: process.env.E2E_PASSWORD };
    }

    // Local Docker stack defaults (infra/docker/compose.yaml); CI sets E2E_USER/E2E_PASSWORD.
    const file = process.env.E2E_CREDENTIALS_FILE ?? 'infra/qa-admin.credentials';
    let text = '';
    try {
        text = readFileSync(file, 'utf8');
    } catch {
        /* no credentials file: fall back to the Compose QA account below */
    }
    const parsed = CREDENTIAL_LINES(text);
    const user = parsed.USERNAME ?? parsed.EMAIL ?? 'qa-admin';
    const password = parsed.PASSWORD ?? 'Qa-Panel-Pass-123!';

    return { user, password };
}

/** The CSRF token Laravel renders in the SPA shell. */
export async function csrfToken(request: APIRequestContext): Promise<string> {
    const response = await request.get('/auth/login');
    expect(response.status(), 'GET /auth/login').toBe(200);
    const html = await response.text();
    const match = /name="csrf-token" content="([^"]+)"/.exec(html);
    if (match === null) throw new Error('No csrf-token meta in /auth/login.');

    return match[1] as string;
}

/** The CSRF token of an authenticated page (the session regenerates it on login). */
export async function authenticatedCsrfToken(request: APIRequestContext): Promise<string> {
    const response = await request.get('/', { headers: { Accept: 'text/html' } });
    expect(response.status(), 'GET / (authenticated)').toBe(200);
    const match = /name="csrf-token" content="([^"]+)"/.exec(await response.text());
    if (match === null) throw new Error('No csrf-token meta in the authenticated document.');

    return match[1] as string;
}

/** Browser-session login through the panel's own JSON endpoint (same one the form uses). */
export async function loginViaApi(
    request: APIRequestContext,
    credentials: AdminCredentials = adminCredentials()
): Promise<void> {
    const token = await csrfToken(request);
    const response = await request.post('/auth/login', {
        headers: { 'X-CSRF-TOKEN': token, Accept: 'application/json' },
        data: { user: credentials.user, password: credentials.password },
    });
    expect(response.status(), 'POST /auth/login').toBe(200);
    const body = (await response.json()) as { data?: { complete?: boolean } };
    expect(body.data?.complete, 'login payload complete').toBe(true);
}

/**
 * A throwaway API context with its own cookie jar. Used by specs that destroy a session (logout)
 * so the shared admin session from auth.setup.ts stays valid for the rest of the run.
 */
export async function isolatedSession(): Promise<APIRequestContext> {
    return playwrightRequest.newContext({
        baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8088',
        ignoreHTTPSErrors: true,
        // Do not inherit the project's authenticated storageState.
        storageState: { cookies: [], origins: [] },
    });
}

/** Logs the page's browser context in via the API (shares cookies with the page). */
export async function loginPage(page: Page): Promise<void> {
    await loginViaApi(page.request);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'plasma-theme');
}

/** Fails the test when the page logs a console error or throws. */
export function collectPageErrors(page: Page): string[] {
    const errors: string[] = [];
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(`pageerror: ${String(error)}`));

    return errors;
}
