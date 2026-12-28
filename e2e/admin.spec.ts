import { expect, test } from '@playwright/test';
import { collectPageErrors } from './support/session';

/*
 * The admin area of the Panel is not made of SDK views: plasma-theme wraps it in its
 * `layout.admin` and restyles it through `[data-plasma-area="admin"]`. These tests prove that,
 * with the extension installed from its package, every admin page renders inside the Plasma shell
 * without console errors.
 */

const ADMIN_PAGES: readonly (readonly [string, string])[] = [
    ['/panel', 'Administration'],
    ['/panel/settings', 'Settings'],
    ['/panel/activity', 'Activity'],
    ['/panel/extensions', 'Extensions'],
    ['/panel/themes', 'Themes'],
    ['/panel/locations', 'Locations'],
    ['/panel/nodes', 'Nodes'],
    ['/panel/servers', 'Servers'],
    ['/panel/users', 'Users'],
    ['/panel/tags', 'Tags'],
    ['/panel/mounts', 'Mounts'],
    ['/panel/eggs', 'Eggs'],
];

test.describe('admin area', () => {
    for (const [path, heading] of ADMIN_PAGES) {
        test(`${path} renders inside the Plasma admin shell (${heading})`, async ({ page }) => {
            const errors = collectPageErrors(page);
            await page.goto(path);

            await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
            await expect(page.locator('[data-plasma-area="admin"]')).toHaveCount(1);
            await expect(page.locator('html')).toHaveAttribute('data-theme', 'plasma-theme');
            await expect(page.locator('link[rel="stylesheet"][href*="extensions/plasma-theme"]')).toHaveCount(1);
            expect(errors, `console errors on ${path}`).toEqual([]);
        });
    }

    test('the admin navigation links to the Plasma Theme Editor', async ({ page }) => {
        await page.goto('/panel');
        const nav = page.locator('[data-plasma-area="admin"] nav').first();

        await expect(nav.getByRole('link', { name: 'Theme Editor' })).toBeVisible();
        await nav.getByRole('link', { name: 'Theme Editor' }).click();
        await expect(page).toHaveURL(/\/panel\/plasma$/);
    });

    test('the extensions page lists the installed Plasma theme', async ({ page }) => {
        await page.goto('/panel/extensions');

        await expect(page.getByRole('heading', { level: 1, name: 'Extensions' })).toBeVisible();
        await expect(page.getByText('plasma-theme').first()).toBeVisible();
    });
});
