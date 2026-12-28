import { expect, test, type Page } from '@playwright/test';
import { fakeServers } from './support/fakeServers';
import { settle } from './support/settle';

/*
 * Visual regression of the Plasma theme (Playwright `toHaveScreenshot`).
 *
 * Baselines are generated inside the Playwright container image (same fonts and Chromium as CI):
 *   docker compose -f infra/docker/compose.yaml --profile tools run --rm e2e npx playwright test e2e/visual.spec.ts --update-snapshots
 * Animations are disabled and external images (gravatar) are blocked + masked so screenshots depend
 * only on the app's own CSS and DOM.
 */

const emptyList = {
    object: 'list',
    data: [],
    meta: { pagination: { total: 0, count: 0, per_page: 50, current_page: 1, total_pages: 1, links: {} } },
};

async function freeze(page: Page, baseURL: string | undefined): Promise<void> {
    // External images (gravatar) would make the pixels depend on the network; the panel itself is
    // served from the configured baseURL host (web/127.0.0.1 locally, a compose alias in Docker).
    const allowedHost = new URL(baseURL ?? 'http://127.0.0.1:8088').hostname;
    await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (
            url.hostname === allowedHost ||
            url.hostname === '127.0.0.1' ||
            url.hostname === 'localhost' ||
            url.protocol === 'data:' ||
            url.protocol === 'blob:'
        )
            return route.continue();
        return route.abort();
    });
    await fakeServers(page);
    await page.route(/\/api\/admin\/servers\?/, (route) => route.fulfill({ json: emptyList }));
}

const images = (page: Page) => page.locator('img');

test.describe('visual regression (desktop 1440×900, anonymous)', () => {
    test.use({ viewport: { width: 1440, height: 900 }, storageState: { cookies: [], origins: [] } });

    test('login page — dark and light', async ({ page, baseURL }) => {
        await freeze(page, baseURL);
        await page.goto('/auth/login');
        await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
        await settle(page);
        await expect(page).toHaveScreenshot('login-dark.png', { fullPage: true, mask: [images(page)] });

        await page.getByRole('button', { name: 'Toggle color scheme' }).first().click();
        await expect(page.locator('html')).toHaveClass(/light/);
        await settle(page);
        await expect(page).toHaveScreenshot('login-light.png', { fullPage: true, mask: [images(page)] });
    });

    const LOGIN_ART = [
        ['gallery', '[data-plasma-marquee]', [{ id: 'one', image: '/assets/extensions/art.svg' }]],
        ['gradient', '[data-plasma-login-gradient]', []],
    ] as const;
    const cases = (['dark', 'light'] as const).flatMap((scheme) =>
        LOGIN_ART.map(([name, selector, data]) => ({ scheme, name, selector, data }))
    );

    for (const { scheme, name, selector, data } of cases) {
        test(`the login form and the ${name} meet without a line (${scheme})`, async ({ page }) => {
            await page.route('**/plasma/gallery', (route) => route.fulfill({ json: { data } }));
            await page.route('**/art.svg', (route) =>
                route.fulfill({
                    contentType: 'image/svg+xml',
                    body: '<svg xmlns="http://www.w3.org/2000/svg" width="3" height="4"><rect width="3" height="4" fill="#3b82f6"/></svg>',
                })
            );
            await page.goto('/auth/login');
            await expect(page.locator(selector)).toBeVisible();
            if (scheme === 'light') await page.getByRole('button', { name: 'Toggle color scheme' }).first().click();
            await expect(page.locator('html')).toHaveClass(new RegExp(scheme));
            await page.waitForTimeout(500);
            const seam = await page.locator(selector).evaluate((art) => art.getBoundingClientRect().left);
            const strip = await page.screenshot({ clip: { x: seam - 1, y: 0, width: 2, height: 900 } });
            const step = await page.evaluate(async (png) => {
                const image = new Image();
                image.src = `data:image/png;base64,${png}`;
                await image.decode();
                const canvas = Object.assign(document.createElement('canvas'), { width: 2, height: image.height });
                const context = canvas.getContext('2d');
                context?.drawImage(image, 0, 0);
                const pixels = context?.getImageData(0, 0, 2, image.height).data ?? new Uint8ClampedArray();
                let largest = 0;
                for (let index = 0; index < pixels.length; index += 8) {
                    for (const channel of [0, 1, 2]) {
                        largest = Math.max(
                            largest,
                            Math.abs((pixels[index + channel] ?? 0) - (pixels[index + 4 + channel] ?? 0))
                        );
                    }
                }

                return largest;
            }, strip.toString('base64'));

            // It was 22 of 255 levels when the edge was visible.
            expect(step).toBeLessThanOrEqual(1);
        });
    }
});

test.describe('visual regression (desktop 1440×900)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test.beforeEach(async ({ page, baseURL }) => {
        await freeze(page, baseURL);
    });

    test('dashboard — dark shell with navigation', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByRole('heading', { level: 1, name: 'Servers' })).toBeVisible();
        await expect(page.getByText('3.44 GiB')).toBeVisible();
        await settle(page);
        await expect(page).toHaveScreenshot('dashboard-dark.png', { fullPage: true, mask: [images(page)] });

        await page.getByRole('button', { name: 'Switch to the light scheme' }).first().click();
        await expect(page.locator('html')).toHaveClass(/light/);
        await settle(page);
        await expect(page).toHaveScreenshot('dashboard-light.png', { fullPage: true, mask: [images(page)] });
    });

    test('themed 404 page', async ({ page }) => {
        await page.goto('/this-page-does-not-exist-qa');
        await expect(page.getByText('404').first()).toBeVisible();
        await settle(page);
        await expect(page).toHaveScreenshot('not-found.png', { fullPage: true, mask: [images(page)] });
    });

    test('admin — overview and the servers table inside the Plasma admin shell', async ({ page }) => {
        await page.goto('/panel');
        await expect(page.getByRole('heading', { level: 1, name: 'Administration' })).toBeVisible();
        await settle(page);
        await expect(page).toHaveScreenshot('admin-overview.png', { fullPage: true, mask: [images(page)] });

        await page.goto('/panel/servers');
        await expect(page.getByRole('heading', { level: 1, name: 'Servers' })).toBeVisible();
        await settle(page);
        await expect(page).toHaveScreenshot('admin-servers.png', { fullPage: true, mask: [images(page)] });
    });

    test('admin — extension settings screen', async ({ page }) => {
        await page.goto('/panel/settings');
        await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
        await settle(page);
        await expect(page).toHaveScreenshot('admin-settings.png', { fullPage: true, mask: [images(page)] });
    });

    test('Theme Editor — Branding & Appearance', async ({ page }) => {
        await page.goto('/panel/plasma');
        await expect(page.getByRole('heading', { name: 'Branding & Appearance' })).toBeVisible({ timeout: 30_000 });
        // The editor is behind the intro splash, which used to be what this screenshot showed.
        await expect(page.locator('#plasma-intro-stage')).toHaveCount(0, { timeout: 25_000 });
        await expect(
            page
                .frameLocator('iframe[title^="Preview:"]')
                .getByRole('heading', { name: 'Servers', includeHidden: true })
        ).toBeVisible();
        await settle(page);
        await expect(page).toHaveScreenshot('theme-editor.png', { fullPage: true, mask: [images(page)] });
    });
});

test.describe('visual regression (mobile 390×844, anonymous)', () => {
    test.use({ viewport: { width: 390, height: 844 }, storageState: { cookies: [], origins: [] } });

    test('login page on mobile', async ({ page, baseURL }) => {
        await freeze(page, baseURL);
        await page.goto('/auth/login');
        await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
        await settle(page);
        await expect(page).toHaveScreenshot('login-mobile.png', { fullPage: true, mask: [images(page)] });
    });
});

test.describe('visual regression (mobile 390×844)', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('dashboard on mobile', async ({ page, baseURL }) => {
        await freeze(page, baseURL);
        await page.goto('/');
        await expect(page.getByRole('heading', { level: 1, name: 'Servers' })).toBeVisible();
        await expect(page.getByText('3.44 GiB')).toBeVisible();
        await settle(page);
        await expect(page).toHaveScreenshot('dashboard-mobile.png', { fullPage: true, mask: [images(page)] });
    });

    test('Theme Editor colour palette on mobile', async ({ page, baseURL }) => {
        await freeze(page, baseURL);
        await page.goto('/panel/plasma');
        await expect(page.getByRole('heading', { name: 'Panel Color Palette' })).toBeVisible({ timeout: 30_000 });
        await expect(page.locator('#plasma-intro-stage')).toHaveCount(0, { timeout: 25_000 });
        const palette = page
            .getByRole('heading', { name: 'Panel Color Palette' })
            .locator('xpath=ancestor::section[1]');
        await palette.scrollIntoViewIfNeeded();
        await settle(page);
        await expect(palette).toHaveScreenshot('theme-editor-palette-mobile.png');
    });
});
