import { expect, test } from '@playwright/test';
import { collectPageErrors } from './support/session';

/*
 * The Plasma theme as a user sees it on the dashboard, the scheme toggle, the 404 page and the
 * Theme Editor screen the extension registers in the admin area. These tests reuse the admin
 * session from auth.setup.ts (storageState).
 */

test.describe('Plasma theme', () => {
    test('the dashboard renders the Plasma shell with its stylesheet and navigation', async ({ page }) => {
        const errors = collectPageErrors(page);
        await page.goto('/');

        await expect(page.locator('html')).toHaveAttribute('data-theme', 'plasma-theme');
        await expect(page.getByRole('heading', { level: 1, name: 'Servers' })).toBeVisible();
        await expect(
            page.locator('link[rel="stylesheet"][href*="extensions/plasma-theme"][href$="/theme.css"]')
        ).toHaveCount(1);
        await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Admin', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Account Settings', exact: true })).toBeVisible();
        expect(errors, 'console errors on the dashboard').toEqual([]);
    });

    test('the scheme toggle switches the dashboard to light and back to dark', async ({ page }) => {
        await page.goto('/');
        const html = page.locator('html');
        await expect(html).toHaveClass(/dark/);

        await page.getByRole('button', { name: 'Switch to the light scheme' }).first().click();
        await expect(html).toHaveClass(/light/);
        await expect(html).not.toHaveClass(/dark/);

        await page.getByRole('button', { name: 'Switch to the dark scheme' }).first().click();
        await expect(html).toHaveClass(/dark/);
    });

    test('unknown paths render the Plasma 404 page', async ({ page }) => {
        await page.goto('/this-page-does-not-exist-qa');

        await expect(page.getByText('404').first()).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'plasma-theme');
    });

    test('every account tab opens in place, without loading the panel again', async ({ page }) => {
        await page.goto('/account');
        const tabs = page.locator('[data-plasma-account-subnav]');
        await expect(tabs).toBeVisible();
        await page.evaluate(() => document.body.setAttribute('data-same-document', ''));

        for (const tab of ['security', 'oauth', 'api', 'ssh', 'activity', 'profile']) {
            await tabs.locator(`[data-plasma-account-tab="${tab}"]`).click();
            // The link is marked current from the URL change alone; wait for the page itself, or the next
            // click lands while the router is still replacing the view (it is then lost in Firefox).
            await expect(page.locator(`[data-plasma-account-page="${tab}"]`)).toBeVisible();
            await expect(tabs.locator(`[data-plasma-account-tab="${tab}"]`)).toHaveAttribute('aria-current', 'page');
            await expect(page.locator('body'), `${tab} reloaded the page`).toHaveAttribute('data-same-document', '');
        }
    });

    for (const from of ['address', 'menu'] as const) {
        test(`the Theme Editor opens on its animation, never on a half-loaded page (${from})`, async ({ page }) => {
            // The editor's code arrives late, as on a first visit over a slow connection.
            await page.route(/chunk\.ThemeEditorV2\..*\.js/, async (route) => {
                await new Promise((resolve) => setTimeout(resolve, 3500));
                await route.continue();
            });
            await page.addInitScript(() => {
                const bare: string[] = [];
                Reflect.set(window, 'plasmaBareFrames', bare);
                const look = () => {
                    const editor = document.querySelector('[data-plasma-editor]') !== null;
                    const shell = document.querySelector('.plasma-shell') !== null;
                    const splash = document.querySelector('#plasma-intro-stage') !== null;
                    if (window.location.pathname === '/panel/plasma' && shell && !editor && !splash) {
                        bare.push(`${Math.round(performance.now())} ms`);
                    }
                    requestAnimationFrame(look);
                };
                requestAnimationFrame(look);
            });
            await page.goto(from === 'address' ? '/panel/plasma' : '/panel');
            if (from === 'menu') await page.getByRole('link', { name: 'Theme Editor' }).first().click();

            await expect(page.locator('#plasma-intro-stage')).toBeVisible();
            await expect(page.locator('[data-plasma-editor]')).toHaveCount(0);
            await expect(page.getByRole('heading', { name: 'Branding & Appearance' })).toBeVisible({ timeout: 30_000 });
            await expect(page.locator('#plasma-intro-stage')).toHaveCount(0, { timeout: 15_000 });

            expect(await page.evaluate(() => Reflect.get(window, 'plasmaBareFrames'))).toEqual([]);
        });
    }

    test('the Theme Editor palette uses preset-style rectangles and fits a mobile screen', async ({ page }) => {
        const errors = collectPageErrors(page);
        await page.setViewportSize({ width: 360, height: 800 });
        await page.goto('/panel/plasma');

        await expect(page.getByRole('heading', { name: 'Panel Color Palette' })).toBeVisible({ timeout: 30_000 });
        await page
            .locator('#plasma-intro-stage')
            .waitFor({ state: 'hidden', timeout: 25_000 })
            .catch(() => {});

        const palette = page
            .getByRole('heading', { name: 'Panel Color Palette' })
            .locator('xpath=ancestor::section[1]');
        await palette.scrollIntoViewIfNeeded();
        const swatches = palette.locator('[data-plasma-token-swatch]');
        await expect(swatches).toHaveCount(14);

        // Every token colour is a rounded rectangle (like the preset cards), not a circle, and it
        // stays inside the card and the viewport; the page never scrolls horizontally.
        const geometry = await page.evaluate(() => {
            const heading = [...document.querySelectorAll('h2')].find(
                (node) => node.textContent === 'Panel Color Palette'
            );
            const card = heading?.closest('section') as HTMLElement;
            const cardRect = card.getBoundingClientRect();
            const boxes = [...card.querySelectorAll<HTMLElement>('[data-plasma-token-swatch]')].map((element) => {
                const rect = element.getBoundingClientRect();
                const style = getComputedStyle(element);
                return {
                    width: rect.width,
                    height: rect.height,
                    radius: Number.parseFloat(style.borderTopLeftRadius),
                    left: rect.left,
                    right: rect.right,
                };
            });
            return {
                boxes,
                cardLeft: cardRect.left,
                cardRight: cardRect.right,
                innerWidth,
                scrollWidth: document.documentElement.scrollWidth,
            };
        });
        expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.innerWidth + 1);
        expect(geometry.boxes.length).toBe(14);
        for (const box of geometry.boxes) {
            expect(box.width, 'swatch wider than tall').toBeGreaterThan(box.height);
            expect(box.width, 'swatch visibly rectangular').toBeGreaterThanOrEqual(36);
            expect(box.radius, 'rounded rectangle, not a pill/circle').toBeLessThanOrEqual(box.height / 2 - 2);
            expect(box.left).toBeGreaterThanOrEqual(geometry.cardLeft);
            expect(box.right).toBeLessThanOrEqual(Math.min(geometry.cardRight, geometry.innerWidth));
        }

        // The editable token is still a labelled colour input hosted by its rectangle.
        await expect(palette.getByLabel('Primary colour')).toHaveCount(1);
        // Dark/Light labels are not squeezed by the card title on a 360 px screen.
        for (const tab of await palette.getByRole('tab').all()) {
            const label = tab.locator('span');
            const clipped = await label.evaluate((node) => node.scrollWidth > node.clientWidth + 1);
            expect(clipped, `tab "${(await tab.textContent())?.trim() ?? ''}" is clipped`).toBe(false);
        }
        expect(errors, 'console errors in the Theme Editor palette (mobile)').toEqual([]);
    });

    test('the Theme Editor is an admin screen registered by the extension', async ({ page }) => {
        const errors = collectPageErrors(page);
        await page.goto('/panel/plasma');

        await expect(page.getByRole('heading', { level: 1, name: 'Branding & Appearance' })).toBeVisible({
            timeout: 30_000,
        });
        await expect(page.getByRole('heading', { name: 'Branding & Appearance' })).toBeVisible();

        const rail = page.locator('[id^="plasma-v2-rail-"]');
        await expect(rail).toHaveCount(8);
        await expect(rail.first()).toHaveAttribute('aria-label', 'Branding & Appearance');
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'plasma-theme');
        expect(errors, 'console errors in the Theme Editor').toEqual([]);
    });
});
