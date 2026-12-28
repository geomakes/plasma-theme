import { expect, test, type Locator, type Page } from '@playwright/test';

/*
 * The Theme Editor promises that every control shows its effect in the live preview. This walks each
 * section and tab, uses every control through the interface and compares the pixels of the preview.
 * Settings no page can show must say what they do in words instead. Nothing is saved.
 */

const TABS: Readonly<Record<string, readonly string[]>> = {
    'Branding & Appearance': ['Colors & Type', 'Site Identity'],
    'Layout & Backgrounds': ['Shell & Grid', 'Console', 'Backgrounds'],
    'Integrations, OAuth & SEO': [],
    'System & Panel Rules': [],
};

interface Preparation {
    readonly tab: string;
    readonly key: string;
    readonly value: string | boolean;
    /** The section that owns the control, when it is not the one being walked. */
    readonly section?: string;
}

/** Set before walking a section, so what depends on another control has something to show. */
const PREPARATIONS: Readonly<Record<string, readonly Preparation[]>> = {
    'Branding & Appearance': [
        { tab: 'Site Identity', key: 'discord_invite_link', value: 'https://discord.gg/plasma' },
        { tab: 'Site Identity', key: 'show_discord_navbar', value: true },
        { tab: 'Site Identity', key: 'support_link', value: 'https://support.example.com' },
        { tab: 'Site Identity', key: 'show_email_navbar', value: true },
    ],
    'Layout & Backgrounds': [
        { tab: 'Console', key: 'side_console_enabled', value: true },
        { tab: 'Console', key: 'side_console_default_open', value: true },
        { tab: 'Shell & Grid', key: 'login_panel_bg_type', value: 'gradient' },
    ],
    'Integrations, OAuth & SEO': [
        // The open drawer would cover the right end of the page.
        { section: 'Layout & Backgrounds', tab: 'Console', key: 'side_console_default_open', value: false },
        { tab: 'OAuth & Auth', key: 'captcha_site_key', value: 'site-key' },
        { tab: 'OAuth & Auth', key: 'captcha_provider', value: 'hcaptcha' },
        { tab: 'Billing & Bot', key: 'billing_url', value: 'https://billing.example.com' },
        { tab: 'Billing & Bot', key: 'ram_upgrade_enabled', value: true },
        { tab: 'Billing & Bot', key: 'ram_upgrade_link', value: '/store' },
        { tab: 'Billing & Bot', key: 'player_count_enabled', value: true },
    ],
};

/** Controls that cannot change a pixel on their own, each with its reason. */
const EXEMPT: Readonly<Record<string, string>> = {
    billing_api_key: 'secret',
    billing_api_identifier: 'secret',
    billing_api_secret: 'secret',
    captcha_secret_key: 'secret',
    captcha_site_key: 'only its presence shows, never the key itself',
    auth_overlay_darkness: 'darkens the uploaded image; there is none',
    home_overlay_darkness: 'darkens the uploaded image; there is none',
};

const FIELD = '[id^="plasma-editor-field-"]';

async function look(page: Page): Promise<string> {
    const frame = page.locator('iframe[title^="Preview:"]');
    // Without a GPU, WebKit needs up to nine seconds for one screenshot and this takes hundreds: there the
    // drawn document is compared, and the pixels are left to the other two engines.
    const pixels =
        page.context().browser()?.browserType().name() === 'webkit'
            ? await frame.evaluate((element) =>
                  element instanceof HTMLIFrameElement ? element.contentDocument?.documentElement.outerHTML : ''
              )
            : (await frame.screenshot({ animations: 'disabled' })).toString('base64');
    const effect = page.locator('[data-plasma-setting-note]');

    return `${await frame.getAttribute('title')}|${(await effect.count()) > 0 ? await effect.innerText() : ''}|${pixels}`;
}

/** Runs `act` and waits for the preview to look different. */
async function expectChange(page: Page, name: string, act: () => Promise<unknown>): Promise<string | null> {
    // The first use may open another page of the preview; what counts is the change on that page.
    const before = await look(page);
    await act();
    const changed = await expect
        .poll(async () => (await look(page)) !== before, { timeout: 4000, intervals: [120, 250, 500] })
        .toBe(true)
        .then(
            () => true,
            () => false
        );

    return changed ? null : name;
}

async function openTab(page: Page, section: string, tab: string | null): Promise<void> {
    await page.getByRole('button', { name: section, exact: true }).click();
    if (tab !== null) await page.getByRole('tab', { name: tab, exact: true }).click();
    await page.waitForTimeout(250);
}

async function prepare(page: Page, walked: string): Promise<void> {
    for (const { section = walked, tab, key, value } of PREPARATIONS[walked] ?? []) {
        await openTab(page, section, tab);
        const field = page.locator(`#plasma-editor-field-${key}`);
        if (typeof value === 'boolean') {
            const toggle = field.getByRole('switch');
            if ((await toggle.getAttribute('aria-checked')) !== String(value)) await toggle.click();
        } else if ((await field.locator('select').count()) > 0) await field.locator('select').selectOption(value);
        else await field.getByRole('textbox').fill(value);
    }
}

async function values(control: Locator): Promise<readonly string[]> {
    return control.evaluate((element) =>
        element instanceof HTMLSelectElement ? [...element.options].map((option) => option.value) : []
    );
}

test('every control of the Theme Editor changes the live preview', async ({ page }) => {
    test.setTimeout(600_000);
    await page.route(/\/api\/admin\//, (route) =>
        route.request().method() === 'GET' ? route.continue() : route.abort()
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/panel/plasma');
    await expect(page.locator('iframe[title^="Preview:"]')).toBeVisible();
    await page.waitForTimeout(1500);

    const still: string[] = [];
    let used = 0;
    const check = async (name: string, act: () => Promise<unknown>) => {
        used += 1;
        const failed = await expectChange(page, name, act);
        if (failed !== null) still.push(failed);
    };

    for (const [section, listed] of Object.entries(TABS)) {
        await prepare(page, section);
        await openTab(page, section, null);
        const tabs =
            listed.length > 0
                ? listed
                : await page.locator('[data-plasma-editor] section [role="tab"]').allInnerTexts();
        for (const tab of tabs) {
            await openTab(page, section, tab);
            const at = `${section} / ${tab}`;

            const groups = page.locator('[data-plasma-editor] section [role="radiogroup"]');
            for (let group = 0; group < (await groups.count()); group += 1) {
                const radios = groups.nth(group).getByRole('radio');
                for (let index = 0; index < (await radios.count()); index += 1) {
                    const radio = radios.nth(index);
                    if ((await radio.getAttribute('aria-checked')) === 'true') continue;
                    await check(`${at} / ${(await radio.innerText()).trim()}`, () => radio.click());
                }
                if ((await radios.count()) > 0) await radios.first().click();
            }

            const ids = await page
                .locator(`[data-plasma-editor] section ${FIELD}`)
                .evaluateAll((nodes) => nodes.map(({ id }) => id).filter((id) => !id.endsWith('-control')));
            for (const id of ids) {
                const key = id.replace('plasma-editor-field-', '');
                if (EXEMPT[key] !== undefined) continue;
                const field = page.locator(`#${id}`);
                const name = `${at} / ${key}`;
                const toggle = field.getByRole('switch');
                const select = field.locator('select');
                const range = field.locator('input[type="range"]');
                const text = field.locator(
                    'input:not([type="file"]):not([type="range"]):not([type="color"]), textarea'
                );
                const move = field.getByRole('button', { name: /^Move .* down$/ });

                for (let index = 0; index < (await toggle.count()); index += 1) {
                    await check(`${name} (switch ${index})`, () => toggle.nth(index).click());
                    await check(`${name} (switch ${index} back)`, () => toggle.nth(index).click());
                }
                if ((await select.count()) > 0) {
                    const current = await select.first().inputValue();
                    for (const value of await values(select.first())) {
                        if (value !== (await select.first().inputValue()))
                            await check(`${name} = ${value}`, () => select.first().selectOption(value));
                    }
                    await select.first().selectOption(current);
                }
                if ((await range.count()) > 0) {
                    const current = await range.first().inputValue();
                    for (const end of ['End', 'Home']) await check(`${name} (${end})`, () => range.first().press(end));
                    await range.first().fill(current);
                }
                if ((await text.count()) > 0 && (await range.count()) === 0) {
                    const current = await text.first().inputValue();
                    const next = /^#[0-9a-f]{6}$/i.test(current)
                        ? '#00ff88'
                        : /^https?:|^\//.test(current)
                          ? ''
                          : `${current}Z9`;
                    await check(`${name} (text)`, () => text.first().fill(next));
                    await text.first().fill(current);
                }
                if ((await move.count()) > 0) await check(`${name} (reorder)`, () => move.first().click());
            }
        }
    }

    console.log(`editor controls used: ${used}`);
    expect(still, 'controls without a visible effect').toEqual([]);
    expect(used).toBeGreaterThan(90);
});
