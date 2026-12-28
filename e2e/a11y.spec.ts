import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fakeServers } from './support/fakeServers';
import { settle } from './support/settle';

/*
 * Automated accessibility audit with axe-core on the main screens, WCAG 2.0/2.1 A and AA rules.
 * Axe checks the rendered DOM, accessible names, roles, contrast and landmarks.
 */

interface Screen {
    readonly name: string;
    readonly path: string;
    readonly heading?: string;
    /** Some screens wait for the Theme Editor intro splash to finish. */
    readonly slow?: boolean;
}

const SCREENS: readonly Screen[] = [
    { name: 'dashboard', path: '/', heading: 'Servers' },
    { name: 'admin overview', path: '/panel', heading: 'Administration' },
    { name: 'admin servers', path: '/panel/servers', heading: 'Servers' },
    { name: 'admin settings', path: '/panel/settings', heading: 'Settings' },
    { name: 'admin users', path: '/panel/users', heading: 'Users' },
    { name: 'theme editor', path: '/panel/plasma', heading: 'Branding & Appearance', slow: true },
];

const audit = async (page: import('@playwright/test').Page) => {
    // A colour measured halfway through a transition belongs to neither scheme.
    await settle(page);

    return new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze();
};

const summaryOf = (results: Awaited<ReturnType<typeof audit>>): string[] =>
    results.violations.map((violation) => {
        const targets = violation.nodes
            .slice(0, 3)
            .map((node) => node.target.join(' '))
            .join(', ');
        return `${violation.id} (${violation.impact ?? 'n/a'}, ${violation.nodes.length}): ${targets}`;
    });

// The public login page needs an anonymous context: an authenticated session is redirected to `/`.
test.describe('a11y: anonymous', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('a11y: login has no WCAG A/AA violations (axe)', async ({ page }) => {
        await page.goto('/auth/login');
        await expect(page.getByRole('heading', { name: 'Welcome back' }).first()).toBeVisible();
        expect(summaryOf(await audit(page)), 'axe violations on login').toEqual([]);
    });
});

// The panel-core 404 page (RootNotFound/ScreenBlock) is outside the theme's layouts, so it is not
// part of this gate.
for (const screen of SCREENS) {
    test(`a11y: ${screen.name} has no WCAG A/AA violations (axe)`, async ({ page }) => {
        await page.goto(screen.path);
        if (screen.heading !== undefined) {
            await expect(page.getByRole('heading', { name: screen.heading }).first()).toBeVisible({
                timeout: screen.slow === true ? 30_000 : 15_000,
            });
        }
        // The splash covers the editor: audit what is under it.
        await expect(page.locator('#plasma-intro-stage')).toHaveCount(0, { timeout: 25_000 });

        expect(summaryOf(await audit(page)), `axe violations on ${screen.name}`).toEqual([]);
    });
}

for (const scheme of ['dark', 'light'] as const) {
    test(`a11y: dashboard folders, open and closed (${scheme}), have no WCAG A/AA violations (axe)`, async ({
        page,
    }) => {
        await fakeServers(page);
        const folder = (id: number, name: string, color: string) => ({
            id,
            parent_id: null,
            name,
            slug: null,
            color,
            sort_order: id,
            children: [],
            servers: [],
            server_count: 0,
        });
        await page.route(/\/extensions\/plasma-theme\/folders$/, (route) =>
            route.fulfill({
                json: {
                    data: [folder(901, 'Survival', '#50fa7b'), folder(902, 'Events', '#ffb86c')],
                    server_ids_in_folders: [],
                },
            })
        );
        await page.goto('/');
        await page.getByRole('button', { name: /^Survival 0 servers/ }).click();
        await expect(page.getByRole('button', { name: /^Survival 0 servers/ })).toHaveAttribute(
            'aria-expanded',
            'false'
        );
        await expect(page.getByRole('button', { name: /^Events 0 servers/ })).toHaveAttribute('aria-expanded', 'true');
        if (scheme === 'light') await page.getByRole('button', { name: 'Switch to the light scheme' }).first().click();

        expect(summaryOf(await audit(page)), 'axe violations on the folders').toEqual([]);
    });
}

const SERVER = '/server/survival';
const SERVER_SCREENS: readonly (readonly [path: string, text: string | RegExp])[] = [
    [SERVER, 'Live usage'],
    [`${SERVER}/dashboard`, 'Server information'],
    [`${SERVER}/files`, 'server.properties'],
    [`${SERVER}/databases`, 's1_world'],
    [`${SERVER}/schedules`, 'Nightly restart'],
    [`${SERVER}/users`, 'sam@example.com'],
    [`${SERVER}/users/new`, /permissions/i],
    [`${SERVER}/backups`, 'Before the update'],
    [`${SERVER}/network`, 'Main'],
    [`${SERVER}/startup`, 'Server jar file'],
    [`${SERVER}/settings`, 'SFTP'],
    [`${SERVER}/activity`, 'Activity'],
    ['/account', 'Email address'],
    ['/account/security', /password/i],
    ['/account/api', /API/],
    ['/account/ssh', /SSH/],
];

for (const scheme of ['dark', 'light'] as const) {
    for (const [path, text] of SERVER_SCREENS) {
        test(`a11y: ${path} (${scheme}) has no WCAG A/AA violations (axe)`, async ({ page }) => {
            await fakeServers(page);
            await page.goto(path);
            await expect(page.locator('#main').getByText(text).first()).toBeAttached();
            if (scheme === 'light') {
                await page.getByRole('button', { name: 'Switch to the light scheme' }).first().click();
                await expect(page.locator('html')).toHaveClass(/light/);
            }

            expect(summaryOf(await audit(page)), `axe violations on ${path} (${scheme})`).toEqual([]);
        });
    }
}

const EDITOR_SECTIONS = [
    'Branding & Appearance',
    'Layout & Backgrounds',
    'Navigation & Links',
    'Integrations, OAuth & SEO',
    'Plasma Addons',
    'System & Panel Rules',
    'Announcements',
];

test('a11y: every Theme Editor section on mobile has no WCAG A/AA violations (axe)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/panel/plasma');
    await expect(page.getByRole('heading', { name: 'Branding & Appearance' })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#plasma-intro-stage')).toHaveCount(0, { timeout: 25_000 });
    for (const section of EDITOR_SECTIONS) {
        await page.getByRole('button', { name: section, exact: true }).first().click();
        await expect(page.getByRole('heading', { name: section }).first()).toBeVisible();

        expect(summaryOf(await audit(page)), `axe violations in ${section}`).toEqual([]);
    }
});
