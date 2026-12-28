import { act, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { queryClient } from '@pterodactyl/sdk';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { setProviderConfig } from '../core/configStore';
import { setPlasmaCaptchaToken } from './captchaStore';
import { authThemes, clearThemeSettings, installFetch, loginModel, setThemeSettings } from './testSupport';
import { resetTestLocale } from './testI18n';

// `renderView` mounts a view without the Panel's ExtensionMount; the dictionary-backed `useT`.
vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

let rendered: RenderedView | undefined;

const UPLOADED = Array.from({ length: 12 }, (_, index) => ({
    id: `art-${index + 1}`,
    name: `Picture ${index + 1}`,
    image: `/extension-files/plasma-theme/art-${index + 1}.webp`,
}));

/** The login with twelve uploaded pictures, once the marquee has replaced the empty panel. */
async function renderGallery(): Promise<HTMLElement> {
    installFetch({ '/plasma/gallery': { body: { data: UPLOADED } } });
    rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
    const { container } = rendered;
    await waitFor(() => expect(container.querySelector('aside[data-plasma-marquee]')).not.toBeNull());

    return container;
}

beforeAll(() => preloadTheme(authThemes), 180_000);

beforeEach(() => {
    setProviderConfig({});
    installFetch();
    setThemeSettings({});
    resetTestLocale();
});

afterEach(() => {
    queryClient.clear();
    rendered?.unmount();
    rendered = undefined;
    setProviderConfig({});
    setPlasmaCaptchaToken('');
    clearThemeSettings();
    resetTestLocale();
    vi.unstubAllGlobals();
    document.head.querySelectorAll('script[data-plasma-captcha]').forEach((script) => script.remove());
});

describe('the game-marquee login screen', () => {
    test('is a full-screen 12-column split: wordmark header, form column, footer and marquee aside', () => {
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const { container } = rendered;
        const root = container.querySelector<HTMLElement>('[data-plasma-login]');

        expect(root?.getAttribute('data-plasma-login-step')).toBe('login');
        expect(root?.className).toContain('min-h-screen');
        expect(root?.className).toContain('grid-cols-1');
        expect(root?.className).toContain('lg:grid-cols-12');

        const steps = [...container.querySelectorAll('h1')];
        expect(steps).toHaveLength(1);
        expect(steps[0]?.textContent).toBe('Welcome back');
        expect(container.textContent).toContain('Sign in to manage your servers.');

        const header = container.querySelector<HTMLElement>('header');
        expect(header?.querySelector('[data-plasma-wordmark]')?.textContent).toContain('Plasma');
        expect(header?.querySelector('button[aria-label="Toggle color scheme"]')).not.toBeNull();

        const username = container.querySelector<HTMLInputElement>('input[name="username"]');
        const password = container.querySelector<HTMLInputElement>('input[name="password"]');
        expect(username).not.toBeNull();
        expect(password).not.toBeNull();
        expect(container.querySelector('input[name="username"]')?.getAttribute('placeholder')).toBe('you@domain.com');
        expect(container.querySelector('input[name="password"]')?.getAttribute('placeholder')).toBe(
            'Enter your password'
        );
        expect(container.querySelector('button[type="submit"]')?.textContent).toContain('Sign in');
        expect(container.querySelector('footer')?.textContent).toContain('Powered by Pterodactyl');
    });

    test('renders 12 uploaded pictures as three columns, each duplicated for the seamless loop', async () => {
        const container = await renderGallery();
        const aside = container.querySelector<HTMLElement>('aside[data-plasma-marquee]');

        expect(aside).not.toBeNull();
        expect(aside?.getAttribute('aria-hidden')).toBe('true');
        expect(aside?.className).toContain('hidden');
        expect(aside?.className).toContain('lg:block');
        expect(aside?.className).toContain('lg:col-span-6');
        // No background of its own and a masked edge: that is what keeps the seam with the form invisible.
        expect(aside?.className).not.toMatch(/(?:^|[\s:])bg-/);
        expect(aside?.className).toContain('plasma-login-fade-start');
        if (aside === null) throw new Error('Marquee aside missing.');

        // The tilt and the three columns.
        const tilt = aside.querySelector<HTMLElement>('.rotate-\\[16deg\\]');
        expect(tilt?.className).toContain('grid-cols-3');
        expect(tilt?.className).toContain('scale-110');
        // The art fades itself; no strip of colour covers it.
        expect(aside.querySelector('.bg-gradient-to-r')).toBeNull();
        expect(aside.querySelector('.plasma-marquee-blur')).toBeNull();
        expect(aside.querySelectorAll('[data-plasma-marquee-vignette]')).toHaveLength(0);
        expect(aside.querySelectorAll('.plasma-marquee-fade')).toHaveLength(0);
        // Poster cards: light surface container, hairline border and the light-only shadow.
        const poster = aside.querySelector<HTMLElement>('[data-plasma-poster]');
        expect(poster?.className).toContain('border-light-outline');
        expect(poster?.className).toContain('dark:border-dark-outline');
        expect(poster?.className).toContain('shadow-sm');
        expect(poster?.className).toContain('dark:shadow-none');

        const columns = [...aside.querySelectorAll<HTMLElement>('[data-plasma-marquee-column]')];
        expect(columns).toHaveLength(3);
        expect(columns.map((column) => column.querySelectorAll('article').length)).toEqual([8, 8, 8]);
        expect(columns[0]?.className).toContain('plasma-marquee-up');
        expect(columns[1]?.className).toContain('plasma-marquee-down');
        expect(columns[2]?.className).toContain('plasma-marquee-up');

        for (const [index, column] of columns.entries()) {
            const posters = UPLOADED.slice(index * 4, index * 4 + 4);
            const cards = [...column.querySelectorAll<HTMLElement>('article')];
            const originals = cards.slice(0, 4);
            const copies = cards.slice(4);

            expect(originals.map((card) => card.getAttribute('data-plasma-poster'))).toEqual(
                posters.map((poster) => poster.id)
            );
            expect(copies.map((card) => card.getAttribute('data-plasma-poster'))).toEqual(
                posters.map((poster) => poster.id)
            );
            expect(originals.every((card) => card.getAttribute('aria-hidden') === null)).toBe(true);
            expect(copies.every((card) => card.getAttribute('aria-hidden') === 'true')).toBe(true);

            const firstImage = originals[0]?.querySelector('img');
            expect(firstImage?.getAttribute('alt')).toBe(posters[0]?.name);
            expect(firstImage?.getAttribute('src')).toBe(posters[0]?.image);
            expect(firstImage?.getAttribute('loading')).toBe('lazy');
            expect(originals.every((card) => card.querySelector('img')?.getAttribute('alt') !== '')).toBe(true);
            expect(copies.every((card) => card.querySelector('img')?.getAttribute('alt') === '')).toBe(true);
            expect(originals.every((card) => card.className.includes('aspect-[3/4]'))).toBe(true);
        }

        expect(aside.querySelectorAll('article')).toHaveLength(24);
        expect(aside.querySelectorAll('img')).toHaveLength(24);
        expect(new Set([...aside.querySelectorAll('img')].map((img) => img.getAttribute('src'))).size).toBe(12);
    });

    test('has no focusable content inside the decorative marquee', async () => {
        const aside = (await renderGallery()).querySelector('aside');

        expect(aside).not.toBeNull();
        expect(aside?.querySelectorAll('a, button, input, select, textarea, [tabindex]')).toHaveLength(0);
    });

    test('a few pictures fill the whole marquee, and only the named ones carry a caption', async () => {
        installFetch({
            '/plasma/gallery': {
                body: {
                    data: [
                        { id: 'one', image: '/extension-files/plasma-theme/one.png' },
                        { id: 'two', name: 'Palworld', image: '/extension-files/plasma-theme/two.webp' },
                    ],
                },
            },
        });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const { container } = rendered;

        await waitFor(() => expect(container.querySelector('[data-plasma-poster="one"]')).not.toBeNull());
        // The composition stays: three columns of four cards, each column repeated once.
        expect(container.querySelectorAll('article')).toHaveLength(24);
        const image = container.querySelector<HTMLImageElement>('[data-plasma-poster="one"] img');
        expect(image?.getAttribute('src')).toBe('/extension-files/plasma-theme/one.png');
        expect(image?.getAttribute('alt')).toBe('');

        // Only the picture that was given a name carries the caption strip and the alt text.
        const named = container.querySelector<HTMLElement>('[data-plasma-poster="two"]:not([data-plasma-poster-copy])');
        expect(named?.textContent).toBe('Palworld');
        expect(named?.querySelector('img')?.getAttribute('alt')).toBe('Palworld');
        expect(container.querySelector('[data-plasma-poster="one"] .bg-gradient-to-t')).toBeNull();
        // The copies stay out of the accessibility tree, caption or not.
        expect(container.querySelector<HTMLImageElement>('[data-plasma-poster-copy] img')?.getAttribute('alt')).toBe(
            ''
        );
    });

    test.each([
        ['nothing was uploaded', {}],
        ['the gallery request fails', { '/plasma/gallery': { status: 500 } }],
    ])('shows the gradient when %s', async (_case, replies) => {
        installFetch(replies);
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const { container } = rendered;

        // Nothing is painted while the answer is pending, so the gradient never flashes behind the art.
        expect(container.querySelector('aside')).not.toBeNull();
        expect(container.querySelector('[data-plasma-login-gradient]')).toBeNull();
        await waitFor(() => expect(container.querySelector('[data-plasma-login-gradient]')).not.toBeNull());
        expect(container.querySelector('[data-plasma-marquee]')).toBeNull();
        expect(container.querySelector('aside img')).toBeNull();
    });

    test('keeps the two ambient glows on the form column and off the marquee', () => {
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const root = rendered.container.querySelector<HTMLElement>('[data-plasma-login-step]');
        const formColumn = root?.children[0] as HTMLElement | undefined;

        expect(root?.querySelectorAll('.plasma-orb-a')).toHaveLength(1);
        // The bottom-right glow was removed: the column's edge cut it and drew a seam.
        expect(root?.querySelectorAll('.plasma-orb-b')).toHaveLength(0);
        expect(formColumn?.className).toContain('overflow-hidden');
    });

    test('the header carries the Stitch language selector beside the theme toggle', () => {
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const header = rendered.container.querySelector('header');
        const select = header?.querySelector<HTMLSelectElement>('select[aria-label="Select language"]');

        expect(select).not.toBeNull();
        expect(select?.value).toBe('en');
        expect(header?.textContent).toContain('English');
        expect(header?.querySelector('button[aria-label="Toggle color scheme"]')).not.toBeNull();
    });
});

describe('login layout settings', () => {
    const mount = (settings: Readonly<Record<string, unknown>>): HTMLElement => {
        setThemeSettings(settings);
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });

        return rendered.container;
    };

    afterEach(clearThemeSettings);

    test.each(['centered', 'minimal'])('%s shows the form alone', (layout) => {
        const container = mount({ login_page: layout });

        expect(container.querySelector('input[name="password"]')).not.toBeNull();
        expect(container.querySelector('aside')).toBeNull();
        expect(container.querySelectorAll('.plasma-orb-a')).toHaveLength(layout === 'minimal' ? 0 : 1);
    });

    test('split_card holds the art and the form in one card', () => {
        const card = mount({ login_page: 'split_card' }).querySelector('section');

        expect(card?.querySelector('aside')).not.toBeNull();
        expect(card?.querySelector('input[name="password"]')).not.toBeNull();
    });

    test('a Login panel image replaces the gallery, and the gradient still wins when chosen', () => {
        const withImage = mount({ login_panel_bg_image: '/files/login.png', login_panel_bg_type: 'image' });
        expect(withImage.querySelector('[data-plasma-poster]')).toBeNull();
        const panel = withImage.querySelector<HTMLElement>('[data-plasma-login-image]');
        expect(panel?.style.backgroundImage).toContain('/files/login.png');

        const gradient = mount({ login_panel_bg_image: '/files/login.png', login_panel_bg_type: 'gradient' });
        expect(gradient.querySelector('[data-plasma-login-image]')).toBeNull();
        expect(gradient.querySelector('[data-plasma-login-gradient]')).not.toBeNull();
    });

    test('the gradient panel replaces the gallery with the two configured colours', () => {
        const container = mount({
            login_panel_bg_type: 'gradient',
            login_panel_gradient_start: '#112233',
            login_panel_gradient_end: '#445566',
        });

        expect(container.querySelector('[data-plasma-marquee]')).toBeNull();
        expect(container.querySelector<HTMLElement>('[data-plasma-login-gradient]')?.style.backgroundImage).toContain(
            'linear-gradient(135deg'
        );
    });
});

describe('login background', () => {
    test('draws the configured picture under its overlay, and none by default', () => {
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        expect(rendered.container.querySelector('[data-plasma-auth-background]')).toBeNull();
        rendered.unmount();

        setThemeSettings({ auth_background_image: '/files/login.png', auth_overlay_darkness: 40 });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const background = rendered.container.querySelector('[data-plasma-auth-background]');
        const picture = background?.querySelector<HTMLElement>('.bg-cover');
        expect(background?.getAttribute('aria-hidden')).toBe('true');
        expect(picture?.style.backgroundImage).toContain('/files/login.png');
    });
});

describe('theme toggle', () => {
    test('switches between light and dark through useTheme and mirrors the active scheme icon', () => {
        Reflect.set(window, 'SiteConfiguration', {
            theme: { settings: {}, scheme: 'dark', schemes: ['dark', 'light'] },
        });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const button = rendered.container.querySelector<HTMLButtonElement>('button[aria-label="Toggle color scheme"]');
        if (button === null) throw new Error('Theme toggle missing.');

        expect(button.querySelector('svg')?.getAttribute('class')).toContain('lucide-sun');

        act(() => {
            fireEvent.click(button);
        });
        expect(document.documentElement.classList.contains('light')).toBe(true);
        expect(button.querySelector('svg')?.getAttribute('class')).toContain('lucide-moon');
        expect(button.getAttribute('aria-label')).toBe('Toggle color scheme');

        act(() => {
            fireEvent.click(button);
        });
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(button.querySelector('svg')?.getAttribute('class')).toContain('lucide-sun');
    });
});

describe('password reveal', () => {
    test('toggles the password input between hidden and text with accessible labels', () => {
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const { container } = rendered;
        const password = container.querySelector<HTMLInputElement>('input[name="password"]');
        const toggle = container.querySelector<HTMLButtonElement>('button[aria-label="Show password"]');
        if (password === null || toggle === null) throw new Error('Password toggle missing.');

        expect(password.type).toBe('password');
        expect(toggle.type).toBe('button');
        expect(toggle.querySelector('svg')?.getAttribute('class')).toContain('lucide-eye');

        act(() => {
            fireEvent.click(toggle);
        });
        expect(password.type).toBe('text');
        expect(toggle.getAttribute('aria-label')).toBe('Hide password');
        expect(toggle.querySelector('svg')?.getAttribute('class')).toContain('lucide-eye-off');

        act(() => {
            fireEvent.click(toggle);
        });
        expect(password.type).toBe('password');
        expect(toggle.getAttribute('aria-label')).toBe('Show password');
    });
});

describe('OAuth providers', () => {
    test('renders Continue-with links to /plasma/oauth/{key} inside the Stitch button-with-icon style', async () => {
        const fetchStub = installFetch({
            '/plasma/oauth/providers': {
                body: {
                    data: [
                        { id: 1, name: 'Discord', provider_key: 'discord', button_colour: '#5865F2', icon: 'discord' },
                        { id: 2, name: 'GitHub', provider_key: 'github', button_colour: '#24292e', icon: 'github' },
                    ],
                },
            },
        });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });

        await waitFor(() => {
            expect(rendered?.container.querySelectorAll('a.plasma-auth-oauth-link')).toHaveLength(2);
        });
        const links = [...rendered.container.querySelectorAll<HTMLAnchorElement>('a.plasma-auth-oauth-link')];

        expect(links.map((link) => link.textContent?.trim())).toEqual([
            'Continue with Discord',
            'Continue with GitHub',
        ]);
        expect(links.map((link) => link.getAttribute('href'))).toEqual([
            '/plasma/oauth/discord',
            '/plasma/oauth/github',
        ]);
        expect(links.every((link) => link.className.includes('rounded-sm'))).toBe(true);
        expect(links.every((link) => link.querySelector('svg') !== null)).toBe(true);
        const dividers = rendered.container.querySelectorAll('[data-plasma-divider="oauth"] [role="separator"]');
        expect(dividers).toHaveLength(2);
        expect(rendered.container.querySelector('[data-plasma-divider="oauth"]')?.textContent?.trim()).toBe('or');
        expect(fetchStub.calls).toContain('/plasma/oauth/providers');
    });

    test('renders no OAuth block (and no divider) when the provider request fails', async () => {
        const fetchStub = installFetch({ '/plasma/oauth/providers': { status: 500, body: {} } });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });

        await waitFor(() => {
            expect(fetchStub.calls).toContain('/plasma/oauth/providers');
        });
        expect(rendered.container.querySelector('[data-plasma-oauth]')).toBeNull();
        expect(rendered.container.querySelector('[data-plasma-divider="oauth"]')).toBeNull();
    });

    test('renders no OAuth block when the panel has no providers', async () => {
        const fetchStub = installFetch();
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });

        await waitFor(() => {
            expect(fetchStub.calls).toContain('/plasma/oauth/providers');
        });
        expect(rendered.container.querySelector('[data-plasma-oauth]')).toBeNull();
        expect(rendered.container.querySelector('[data-plasma-divider="oauth"]')).toBeNull();
    });
});

describe('login model wiring', () => {
    test('a model with a custom submit receives the form submission', () => {
        const submit = vi.fn();
        rendered = renderView('page.auth.login', {
            themes: authThemes,
            model: loginModel({ submit }),
        });
        const form = rendered.container.querySelector('form');
        if (form === null) throw new Error('Login form missing.');

        act(() => {
            fireEvent.submit(form);
        });
        expect(submit).toHaveBeenCalledTimes(1);
    });
});
