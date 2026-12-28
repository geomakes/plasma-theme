import { expect, test } from '@playwright/test';
import { adminCredentials, collectPageErrors, csrfToken, loginViaApi } from './support/session';

/*
 * Authentication flows against the real panel with the Plasma theme active.
 * The public login tests run in an anonymous context; the sign-out test reuses the shared admin
 * session from auth.setup.ts (the panel throttles logins to 10/min per IP).
 */

test.describe('login (public)', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('renders the Plasma login: marquee, language selector and the theme stylesheet', async ({ page }) => {
        const errors = collectPageErrors(page);
        await page.goto('/auth/login');

        await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
        await expect(page.locator('select[aria-label="Select language"]')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Toggle color scheme' }).first()).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'plasma-theme');
        await expect(page.locator('link[rel="stylesheet"][href*="extensions/plasma-theme"]')).toHaveCount(1);
        expect(errors, 'console errors on the login page').toEqual([]);
    });

    test('the language selector translates the login page and switches back', async ({ page }) => {
        await page.goto('/auth/login');
        const select = page.locator('select[aria-label="Select language"]');
        await expect(select).toHaveValue('en');

        await select.selectOption('es');
        await expect(page.getByRole('heading', { name: 'Bienvenido de nuevo' })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', 'es');

        await select.selectOption('en');
        await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    });

    test('the theme toggle switches the login between dark and light', async ({ page }) => {
        await page.goto('/auth/login');
        const html = page.locator('html');
        await expect(html).toHaveClass(/dark/);

        await page.getByRole('button', { name: 'Toggle color scheme' }).first().click();
        await expect(html).not.toHaveClass(/dark/);
        await expect(html).toHaveClass(/light/);

        await page.getByRole('button', { name: 'Toggle color scheme' }).first().click();
        await expect(html).toHaveClass(/dark/);
    });

    test('a wrong password is rejected with the generic credentials error, without a session', async ({ request }) => {
        const token = await csrfToken(request);
        const response = await request.post('/auth/login', {
            headers: { 'X-CSRF-TOKEN': token, Accept: 'application/json' },
            data: { user: adminCredentials().user, password: 'definitely-not-the-password' },
        });

        expect(response.status()).toBe(400);
        const body = (await response.json()) as { errors?: { detail?: string }[] };
        expect(JSON.stringify(body.errors ?? [])).toContain('No account matching those credentials could be found.');

        const account = await request.get('/api/client/account', { headers: { Accept: 'application/json' } });
        expect(account.status()).toBe(401);
    });

    test('a valid login creates an admin session and lands on the Plasma dashboard', async ({ page }) => {
        await loginViaApi(page.request);
        await page.goto('/');

        await expect(page.getByRole('heading', { level: 1, name: 'Servers' })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'plasma-theme');
        await expect(page.getByRole('button', { name: `Account menu for ${adminCredentials().user}` })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Admin', exact: true })).toBeVisible();
    });
});

test.describe('session', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('signing out destroys the browser session', async ({ page }) => {
        await loginViaApi(page.request);
        await page.goto('/');
        await expect(page.getByRole('heading', { level: 1, name: 'Servers' })).toBeVisible();

        await page.getByRole('button', { name: `Account menu for ${adminCredentials().user}` }).click();
        await page.getByRole('menuitem', { name: 'Sign out' }).click();

        await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible({ timeout: 30_000 });
        const account = await page.request.get('/api/client/account', { headers: { Accept: 'application/json' } });
        expect(account.status()).toBe(401);
    });
});
