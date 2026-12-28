import { expect, test } from '@playwright/test';
import { collectPageErrors } from './support/session';

/*
 * The Login Art Gallery of the Theme Editor (Layout & Backgrounds → Shell & Grid) against the real
 * panel: a picture chosen in the browser is stored, drawn as a thumbnail and served from
 * /extension-files, and removing it empties the gallery again. Everything here saves immediately,
 * so the test cleans up through the same interface an administrator uses.
 */

const PIXEL = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
);

test('an administrator uploads sign-in art and removes it again, without leaving the editor', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/panel/plasma');

    await page.getByRole('button', { name: 'Layout & Backgrounds', exact: true }).click();
    await page.getByRole('tab', { name: 'Shell & Grid', exact: true }).click();

    const card = page
        .locator('section')
        .filter({ has: page.getByRole('heading', { name: 'Login Art Gallery' }) })
        .last();
    await expect(card).toBeVisible();
    await expect(card.getByText('Auto-saved')).toBeVisible();

    await card
        .getByLabel('Add sign-in gallery images')
        .setInputFiles([{ name: 'art.png', mimeType: 'image/png', buffer: PIXEL }]);

    const thumbnail = card.getByRole('img', { name: 'Gallery picture 1' });
    await expect(thumbnail).toBeVisible();
    const source = await thumbnail.getAttribute('src');
    expect(source).toMatch(/^\/extension-files\/plasma-theme\/[a-f0-9]{40}\.png$/);
    expect((await page.request.get(source as string)).status(), 'the stored picture is served').toBe(200);

    // The name is what the sign-in card draws over the picture; it saves when the field is left.
    const name = card.getByLabel('Name of gallery picture 1');
    await name.fill('Minecraft');
    await name.press('Enter');
    await expect(card.getByText('Minecraft')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Layout & Backgrounds', exact: true }).click();
    await page.getByRole('tab', { name: 'Shell & Grid', exact: true }).click();
    await expect(card.getByLabel('Name of gallery picture 1')).toHaveValue('Minecraft');

    await card.getByRole('button', { name: 'Remove gallery picture 1' }).click();
    await page.getByRole('button', { name: 'Remove picture' }).click();

    await expect(card.getByText('No gallery art yet')).toBeVisible();
    expect(errors, 'console errors in the Theme Editor').toEqual([]);
});
