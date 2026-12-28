import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, waitFor } from '@testing-library/react';
import { http, queryClient } from '@pterodactyl/sdk';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { setProviderConfig, setProviderConfigPreview } from '../../../core/configStore';
import { resetThemeOverlay, setThemeSettingsPreview } from '../../../core/themeOverlay';
import { registerPlasmaServerChrome } from '../../../overview/serverChrome';
import { PLASMA_LINKS_QUERY_KEY } from '../../../shell/plasmaLinks';
import { DEFAULT_THEME_FORM, PROVIDER_DEFAULTS } from '../../editorModel';
import { providerPayloadFromForm } from '../../editorState';
import { ANNOUNCEMENT_QUERY_KEY } from '../sections/announcements/announcementModel';
import { setAnnouncementDraft } from '../sections/announcements/announcementPreviewStore';
import { PreviewPane } from './PreviewPane';
import { PREVIEW_PAGES, PREVIEW_TARGETS, previewNote, previewTarget, type PreviewPage } from './previewTargets';

vi.mock('../../../i18n', () => {
    const translation = {
        locale: 'en',
        t: (key: string, values?: Record<string, unknown>) =>
            values === undefined ? key : `${key} ${Object.values(values).join(' ')}`,
    };

    return { useT: () => translation, intlLocale: () => 'en' };
});

const manifest = JSON.parse(readFileSync('extension.json', 'utf8')) as {
    theme: { settings: Record<string, { type: string; options?: Record<string, string> }> };
};

/** Everything the page needs so a setting can show: a URL for a link's switch, an image for its overlay. */
const THEME_BASE = {
    ...DEFAULT_THEME_FORM,
    home_background_image: '/files/home.png',
    auth_background_image: null,
    console_prelude: 'Hi',
};
const PROVIDER_BASE = {
    ...PROVIDER_DEFAULTS,
    site_name: 'Plasma',
    support_link: 'https://support.example.com',
    show_email_navbar: true,
    discord_invite_link: 'https://discord.gg/plasma',
    show_discord_navbar: true,
    billing_enabled: true,
    billing_url: 'https://billing.example.com',
    ram_upgrade_enabled: true,
    ram_upgrade_threshold: '80',
    ram_upgrade_title: 'Title',
    ram_upgrade_text: 'Text',
    ram_upgrade_link: '/store',
    player_count_enabled: true,
    player_count_placement: 'sidebar',
    captcha_provider: 'hcaptcha',
    captcha_site_key: 'key',
    side_console_enabled: true,
    side_console_default_open: false,
    side_console_hide_on_console: false,
};

/** Values to try for the settings whose type does not say which other values exist. */
const OTHER_VALUES: Readonly<Record<string, readonly unknown[]>> = {
    quick_actions_order: ['community,deploy,billing,support'],
    live_usage_graphs: ['cpu', 'memory', 'network', 'network,cpu,memory', 'none'],
    console_prompt: ['root@host~'],
    console_prelude: ['', 'Welcome'],
    sftp_host_overrides: ['node.example.com=sftp.example.com'],
    seo_meta_title: ['My panel'],
    seo_meta_description: ['Servers for everyone'],
    ignored_backup_paths: ['logs/'],
    login_panel_bg_image: ['/files/login.png'],
    home_background_image: [null],
    auth_background_image: ['/files/auth.png'],
    logo_dark: ['/files/dark.svg'],
    logo_light: ['/files/light.svg'],
    favicon: ['/files/icon.png'],
    site_name: ['Other host'],
    copyright_text: ['Other host © 2027'],
    discord_invite_link: [''],
    support_link: ['', 'mailto:help@example.com'],
    billing_platform: ['paymenter'],
    billing_url: [''],
    ram_upgrade_threshold: ['100'],
    ram_upgrade_title: ['Other'],
    ram_upgrade_text: ['Other'],
    ram_upgrade_link: [''],
    player_count_placement: ['stat_block', 'server_card'],
    trash_auto_delete_hours: ['24'],
    captcha_provider: ['none', 'google_recaptcha', 'cloudflare_turnstile'],
    captcha_site_key: [''],
    side_console_label: ['Terminal'],
    side_console_position: ['left'],
    side_console_width: ['600'],
};
/** Settings that need another one switched on first. */
const REQUIRES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
    login_panel_gradient_start: { login_panel_bg_type: 'gradient' },
    login_panel_gradient_end: { login_panel_bg_type: 'gradient' },
    auth_overlay_darkness: { auth_background_image: '/files/auth.png' },
    side_console_width: { side_console_default_open: true },
    // The billing plan's own upgrade page comes before this link.
    ram_upgrade_link: { billing_enabled: false },
};

function otherValues(key: string, current: unknown): readonly unknown[] {
    const listed = OTHER_VALUES[key];
    if (listed !== undefined) return listed;
    if (typeof current === 'boolean') return [!current];
    const setting = manifest.theme.settings[key];
    if (setting?.options !== undefined) return Object.keys(setting.options).filter((value) => value !== current);
    if (setting?.type === 'color') return ['#123456'];
    if (typeof current === 'number') return [current + 1];

    throw new Error(`Say which other values "${key}" can take.`);
}

beforeAll(() => {
    registerPlasmaServerChrome();
    Object.defineProperty(window.HTMLIFrameElement.prototype, 'srcdoc', {
        configurable: true,
        set: () => {
            // jsdom does not implement srcdoc; the component drives the frame document itself.
        },
    });
});

beforeEach(() => {
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('{}', { status: 404 }))
    );
    queryClient.clear();
    queryClient.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } });
    queryClient.setQueryData(PLASMA_LINKS_QUERY_KEY, []);
    queryClient.setQueryData(['plasma', 'egg-images'], { egg: '/files/egg.png' });
    queryClient.setQueryData(['plasma', 'oauth-providers'], []);
    queryClient.setQueryData(ANNOUNCEMENT_QUERY_KEY, []);
});

afterEach(() => {
    close();
    setAnnouncementDraft(null);
    setProviderConfigPreview(null);
    setProviderConfig({});
    resetThemeOverlay();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

let rendered: RenderedView | undefined;

function close(): void {
    rendered?.unmount();
    rendered = undefined;
}

/** The markup without what says nothing visible: generated ids, empty styles and the order of attributes. */
function comparable(element: Element): string {
    return element.outerHTML.replace(/<([\w-]+)((?: [\w:-]+="[^"]*")+)/g, (_, tag: string, attributes: string) => {
        const kept = (attributes.match(/[\w:-]+="[^"]*"/g) ?? []).filter(
            (attribute) => !/^(?:id|for|aria-controls|aria-labelledby)=|^style=""$/.test(attribute)
        );

        return `<${tag} ${kept.sort().join(' ')}`;
    });
}

async function open(page: PreviewPage, scheme: 'dark' | 'light' = 'dark'): Promise<() => string> {
    const view = renderWithTheme(<PreviewPane page={page} viewport='desktop' scheme={scheme} />);
    rendered = view;
    const document = await waitFor(() => {
        const frame = view.container.querySelector('iframe')?.contentDocument;
        if (frame?.body.firstElementChild === null || frame === null || frame === undefined) throw new Error('empty');

        return frame;
    });
    // The frame sections load lazily.
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 60));
    });

    return () =>
        [document.documentElement.cloneNode(false) as Element, ...document.body.children]
            .map(comparable)
            .sort()
            .join('\n');
}

async function change(theme: object, provider: object): Promise<void> {
    await act(async () => {
        setThemeSettingsPreview({ ...THEME_BASE, ...theme });
        setProviderConfigPreview(
            providerPayloadFromForm({ ...PROVIDER_BASE, ...provider } as typeof PROVIDER_DEFAULTS)
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

const THEME_KEYS = Object.keys(manifest.theme.settings);
const PROVIDER_KEYS = Object.keys(PROVIDER_DEFAULTS);

test('every setting of the editor says where it shows', () => {
    const missing = [...THEME_KEYS, ...PROVIDER_KEYS].filter(
        (key) => !/^(dark|light)_/.test(key) && PREVIEW_TARGETS[key] === undefined
    );

    expect(missing).toEqual([]);
});

test.each(PREVIEW_PAGES.map(({ id }) => id))('the %s page is drawn from the panel components', async (page) => {
    await change({}, {});
    const html = await open(page);

    expect(html().length).toBeGreaterThan(1500);
});

test('a setting that waits for another one says so until it is met', () => {
    const base = { ...DEFAULT_THEME_FORM, ...PROVIDER_DEFAULTS };

    expect(previewNote('ram_upgrade_title', base)).toContain('RAM upgrade alert');
    expect(previewNote('ram_upgrade_title', { ...base, ram_upgrade_enabled: true })).toBeNull();
    expect(previewNote('login_panel_gradient_end', base)).toContain('Gradient');
    expect(previewNote('login_panel_gradient_end', { ...base, login_panel_bg_type: 'gradient' })).toBeNull();
    expect(previewNote('server_card', base)).toBeNull();
    expect(previewNote('ignored_backup_paths', { ...base, ignored_backup_paths: 'logs/\ncache/' })).toBe(
        'New backups skip: logs/, cache/'
    );
});

describe('a changed setting changes its preview', () => {
    test.each([
        ...THEME_KEYS.map((key) => ['theme', key] as const),
        ...PROVIDER_KEYS.map((key) => ['provider', key] as const),
    ])('%s: %s', async (group, key) => {
        const base: Record<string, unknown> = group === 'theme' ? THEME_BASE : PROVIDER_BASE;
        const target = previewTarget(key);
        const needed = REQUIRES[key] ?? {};
        const apply = (value: Record<string, unknown>) =>
            group === 'theme' ? change({ ...needed, ...value }, {}) : change({}, { ...needed, ...value });

        for (const value of otherValues(key, base[key])) {
            if (target.effect !== undefined) {
                if (key !== 'allow_startup_command')
                    expect(target.effect(value), `${key}=${String(value)}`).not.toBe(target.effect(base[key]));
                continue;
            }
            const page = typeof target.page === 'function' ? target.page(value) : (target.page ?? 'dashboard');
            await apply({});
            const html = await open(page, target.scheme);
            const before = html();
            await apply({ [key]: value });
            await waitFor(() => expect(html() === before, `${key}=${String(value)} on ${page}`).toBe(false));
            // Going back shows exactly what there was: nothing sticks from a discarded draft.
            await apply({});
            await waitFor(() => expect(html(), `${key} restored on ${page}`).toBe(before));
            close();
        }
    });
});

describe("the administrator's content", () => {
    const link = (values: object) => ({
        id: 1,
        type: 'link',
        scope: 'server',
        label: 'L',
        url: '/',
        icon: null,
        new_tab: false,
        enabled: true,
        permission: null,
        order: 0,
        badge_text: null,
        badge_background: null,
        badge_color: null,
        badge_icon: null,
        children: [],
        ...values,
    });

    test.each([
        ['server', 'server'],
        ['dashboard', 'dashboard'],
        ['account', 'account'],
        ['always', 'dashboard'],
        ['always', 'account'],
        ['always', 'server'],
    ] as const)('%s links appear and disappear on the %s page', async (scope, page) => {
        await change({}, {});
        const html = await open(page);
        const category = link({
            id: 9,
            scope,
            type: 'dropdown',
            label: 'My tools',
            children: [link({ id: 10, scope, label: 'Wiki', url: 'https://wiki.example.com' })],
        });
        await act(
            async () =>
                void queryClient.setQueryData(PLASMA_LINKS_QUERY_KEY, [
                    link({ id: 2, scope, label: 'Shop', url: 'https://shop.example.com' }),
                    category,
                ])
        );
        await waitFor(() => expect(html()).toContain('Shop'));
        expect(html()).toContain('Wiki');
        if (scope !== 'account') expect(html()).toContain('My tools');

        await act(async () => void queryClient.setQueryData(PLASMA_LINKS_QUERY_KEY, []));
        await waitFor(() => expect(html()).not.toContain('Shop'));
        expect(html()).not.toContain('Wiki');
    });

    test('an announcement shows while it is being written and goes when it is disabled', async () => {
        const draft = {
            id: null,
            enabled: true,
            type: 'info',
            placement: 'above-content',
            variation: 'split',
            icon: '',
            title: 'Maintenance',
            text: 'Tonight',
            buttonLabel: '',
            buttonLink: '',
        };
        const html = await open('console');
        await act(async () => setAnnouncementDraft(draft));
        await waitFor(() => expect(html()).toContain('Maintenance'));
        await act(async () => setAnnouncementDraft({ ...draft, enabled: false }));
        await waitFor(() => expect(html()).not.toContain('Maintenance'));
    });

    test('an announcement being edited takes the place of the saved one', async () => {
        const saved = {
            id: 4,
            enabled: true,
            variation: 'split',
            placement: 'above-content',
            type: 'info',
            icon: null,
            title: 'Saved title',
            text: 'Saved text',
            button_label: null,
            button_link: null,
            egg_ids: null,
            node_ids: null,
            is_permanent: true,
            expires_at: null,
            order: 0,
        };
        queryClient.setQueryData(ANNOUNCEMENT_QUERY_KEY, [saved, { ...saved, id: 5, title: 'The other one' }]);
        const html = await open('console');
        await waitFor(() => expect(html()).toContain('Saved title'));

        await act(async () =>
            setAnnouncementDraft({
                id: 4,
                enabled: true,
                type: 'warning',
                placement: 'above-content',
                variation: 'solid',
                icon: 'info',
                title: 'New title',
                text: 'New text',
                buttonLabel: 'Read more',
                buttonLink: 'https://status.example.com',
            })
        );

        await waitFor(() => expect(html()).toContain('New title'));
        expect(html()).not.toContain('Saved title');
        expect(html()).toContain('The other one');
        expect(html()).toContain('Read more');
        expect(html()).toContain('https://status.example.com');
    });
});

test('the preview is drawn before the images and the sign-in providers have loaded', async () => {
    vi.spyOn(http, 'request').mockReturnValue(new Promise(() => undefined));
    queryClient.removeQueries({ queryKey: ['plasma', 'egg-images'] });
    queryClient.removeQueries({ queryKey: ['plasma', 'oauth-providers'] });

    const html = await open('dashboard');

    expect(html()).toContain('Survival SMP');
    expect(html()).not.toContain('/files/egg.png');
});

test.each(PREVIEW_PAGES.map(({ id }) => id).filter((id) => id !== 'search'))(
    'the uploaded logo is on the %s page, in both schemes with only one of the two',
    async (page) => {
        for (const [key, scheme] of [
            ['logo_dark', 'dark'],
            ['logo_dark', 'light'],
            ['logo_light', 'dark'],
            ['logo_light', 'light'],
        ] as const) {
            await change({ [key]: '/files/mine.svg' }, {});
            const html = await open(page, scheme);
            expect(html(), `${key} in ${scheme}`).toContain('/files/mine.svg');
            close();
        }
    }
);

test('clicks and keys do nothing in the preview, and nothing is requested for the sample servers', async () => {
    const view = renderWithTheme(<PreviewPane page='server' viewport='desktop' scheme='dark' />);
    rendered = view;
    const frame = await waitFor(() => {
        const document = view.container.querySelector('iframe')?.contentDocument;
        const anchor = document?.querySelector('a');
        if (anchor === null || anchor === undefined) throw new Error('empty');

        return anchor;
    });
    const click = new (frame.ownerDocument.defaultView as Window & typeof globalThis).MouseEvent('click', {
        bubbles: true,
        cancelable: true,
    });
    frame.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
});
