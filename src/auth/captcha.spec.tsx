import { act, fireEvent, waitFor, within } from '@testing-library/react';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { http } from '@pterodactyl/sdk';
import { preloadTheme, renderView, renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { setProviderConfig } from '../core/configStore';
import { PanelHostContext, type PanelHost } from '../core/panelHost';
import { installPlasmaCaptchaInterceptor } from './captchaInterceptor';
import { CaptchaWidget } from './CaptchaWidget';
import type { CaptchaProviderName, CaptchaRenderOptions } from './captchaProviders';
import { getPlasmaCaptchaToken, resetPlasmaCaptcha, setPlasmaCaptchaToken } from './captchaStore';
import { authThemes, clearThemeSettings, installFetch, loginModel, setThemeSettings } from './testSupport';

// `renderView` mounts a view without the Panel's ExtensionMount; the dictionary-backed `useT`.
vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

let rendered: RenderedView | undefined;

function PanelCaptcha() {
    return <div id='panel-recaptcha' data-testid='panel-captcha' />;
}

const SCRIPT_HOSTS: readonly (readonly [CaptchaProviderName, string])[] = [
    ['cloudflare_turnstile', 'challenges.cloudflare.com/turnstile/v0/api.js'],
    ['google_recaptcha', 'www.google.com/recaptcha/api.js'],
    ['hcaptcha', 'js.hcaptcha.com/1/api.js'],
];

beforeAll(() => preloadTheme(authThemes), 180_000);

beforeEach(() => {
    setProviderConfig({});
    installFetch();
    setThemeSettings({});
    setPlasmaCaptchaToken('');
    installPlasmaCaptchaInterceptor();
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    setProviderConfig({});
    clearThemeSettings();
    setPlasmaCaptchaToken('');
    resetPlasmaCaptcha();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, 'turnstile');
    Reflect.deleteProperty(window, 'grecaptcha');
    Reflect.deleteProperty(window, 'hcaptcha');
    document.head.querySelectorAll('script[data-plasma-captcha]').forEach((script) => script.remove());
});

function scriptFor(provider: CaptchaProviderName): HTMLScriptElement | null {
    return document.head.querySelector<HTMLScriptElement>(`script[data-plasma-captcha="${provider}"]`);
}

describe('CaptchaWidget provider scripts', () => {
    test('loads the right script and sets the provider marker for each configured provider', () => {
        for (const [provider, host] of SCRIPT_HOSTS) {
            setProviderConfig({ captcha_provider: provider, captcha_site_key: `${provider}-site-key` });
            rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
            const { container } = rendered;

            expect(container.querySelector('.plasma-auth-captcha')?.getAttribute('data-plasma-captcha')).toBe(provider);
            expect(scriptFor(provider)?.getAttribute('src')).toContain(host);
            expect(scriptFor(provider)?.getAttribute('src')).toContain('onload=__plasma');
            expect(
                container.querySelector<HTMLInputElement>('input[type="hidden"][name="plasma_captcha"]')
            ).not.toBeNull();

            rendered.unmount();
            rendered = undefined;
            document.head.querySelectorAll('script[data-plasma-captcha]').forEach((script) => script.remove());
        }
    });

    test('turns a script error into a visible error state whose Try again loads the script again', async () => {
        setProviderConfig({ captcha_provider: 'hcaptcha', captcha_site_key: 'hcaptcha-site-key' });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const first = scriptFor('hcaptcha');
        if (first === null) throw new Error('hCaptcha script was not appended.');

        act(() => {
            first.dispatchEvent(new Event('error'));
        });
        await waitFor(() => {
            expect(rendered?.container.querySelector('.plasma-auth-captcha-error')).not.toBeNull();
        });
        expect(rendered.container.textContent).toContain('Verification could not load.');
        expect(
            rendered.container.querySelector('.plasma-auth-captcha')?.getAttribute('data-plasma-captcha-state')
        ).toBe('error');
        expect(first.isConnected).toBe(false);

        const retry = [...rendered.container.querySelectorAll('button')].find(
            (button) => button.textContent?.trim() === 'Try again'
        );
        if (retry === undefined) throw new Error('Try again button missing.');
        act(() => {
            fireEvent.click(retry);
        });
        await waitFor(() => {
            expect(scriptFor('hcaptcha')).not.toBeNull();
        });
        expect(scriptFor('hcaptcha')).not.toBe(first);
        expect(
            rendered.container.querySelector('.plasma-auth-captcha')?.getAttribute('data-plasma-captcha-state')
        ).toBe('loading');
    });
});

describe('CaptchaWidget token handling', () => {
    test('renders through the provider API, mirrors its token into plasma_captcha, and resets on expiry', async () => {
        const calls: { readonly container: HTMLElement; readonly options: CaptchaRenderOptions }[] = [];
        const render = vi.fn((container: HTMLElement, options: CaptchaRenderOptions): string => {
            calls.push({ container, options });

            return 'widget-1';
        });
        const reset = vi.fn();
        Reflect.set(window, 'turnstile', { render, reset });
        setProviderConfig({ captcha_provider: 'cloudflare_turnstile', captcha_site_key: 'turnstile-site-key' });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const { container } = rendered;

        await waitFor(() => {
            expect(render).toHaveBeenCalledTimes(1);
        });
        const hidden = container.querySelector<HTMLInputElement>('input[type="hidden"][name="plasma_captcha"]');
        const renderedCall = calls[0];
        expect(renderedCall?.options.sitekey).toBe('turnstile-site-key');
        expect(renderedCall?.options.theme).toBe('dark');
        expect(renderedCall?.container.isConnected).toBe(true);
        expect(container.querySelector('.plasma-auth-captcha')?.getAttribute('data-plasma-captcha-state')).toBe(
            'ready'
        );
        expect(hidden?.value).toBe('');

        act(() => {
            renderedCall?.options.callback('token-abc');
        });
        expect(getPlasmaCaptchaToken()).toBe('token-abc');
        expect(hidden?.value).toBe('token-abc');

        act(() => {
            renderedCall?.options['expired-callback']();
        });
        expect(getPlasmaCaptchaToken()).toBe('');
        expect(hidden?.value).toBe('');

        act(() => {
            renderedCall?.options.callback('token-again');
        });
        act(() => {
            resetPlasmaCaptcha();
        });
        expect(reset).toHaveBeenCalledWith('widget-1');
        expect(hidden?.value).toBe('');
    });

    test('waits for grecaptcha.ready before rendering', async () => {
        const render = vi.fn((_container: HTMLElement, _options: CaptchaRenderOptions): string => 'widget-google');
        const ready = vi.fn((callback: () => void) => callback());
        Reflect.set(window, 'grecaptcha', { render, ready, reset: vi.fn() });
        setProviderConfig({ captcha_provider: 'google_recaptcha', captcha_site_key: 'google-site-key' });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });

        await waitFor(() => {
            expect(render).toHaveBeenCalledTimes(1);
        });
        expect(ready).toHaveBeenCalledTimes(1);
        expect(scriptFor('google_recaptcha')).toBeNull();
    });

    test('coexists with the panel reCAPTCHA (model.Captcha) without duplicate ids', async () => {
        const render = vi.fn((_container: HTMLElement, _options: CaptchaRenderOptions): string => 'widget-google');
        Reflect.set(window, 'grecaptcha', { render, reset: vi.fn() });
        setProviderConfig({ captcha_provider: 'google_recaptcha', captcha_site_key: 'google-site-key' });
        rendered = renderView('page.auth.login', {
            themes: authThemes,
            model: loginModel({ Captcha: PanelCaptcha }),
        });

        await waitFor(() => {
            expect(render).toHaveBeenCalledTimes(1);
        });
        const { container } = rendered;
        expect(container.querySelector('[data-testid="panel-captcha"]')).not.toBeNull();
        expect(container.querySelector('.plasma-auth-captcha')?.getAttribute('data-plasma-captcha')).toBe(
            'google_recaptcha'
        );
        expect(container.querySelectorAll('input[type="hidden"][name="plasma_captcha"]')).toHaveLength(1);

        const ids = [...container.querySelectorAll('[id]')].map((node) => node.id);
        expect(ids.length).toBeGreaterThan(3);
        expect(new Set(ids).size).toBe(ids.length);
    });
});

describe('CaptchaWidget life cycle', () => {
    const state = () =>
        rendered?.container.querySelector('.plasma-auth-captcha')?.getAttribute('data-plasma-captcha-state');

    function mountWith(api: Readonly<Record<string, unknown>>): RenderedView {
        Reflect.set(window, 'turnstile', api);
        setProviderConfig({ captcha_provider: 'cloudflare_turnstile', captcha_site_key: 'site-key' });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });

        return rendered;
    }

    test('a provider that refuses to render shows the error, and Try again renders it', async () => {
        const render = vi
            .fn((_container: HTMLElement, _options: CaptchaRenderOptions): string => 'widget-1')
            .mockImplementationOnce(() => {
                throw new Error('Invalid site key');
            });
        const { container } = mountWith({ render });
        await waitFor(() => expect(state()).toBe('error'));

        fireEvent.click(within(container).getByRole('button', { name: 'Try again' }));
        await waitFor(() => expect(state()).toBe('ready'));
        expect(render).toHaveBeenCalledTimes(2);
    });

    test('a challenge error drops the token', async () => {
        const render = vi.fn((_container: HTMLElement, _options: CaptchaRenderOptions): string => 'widget-1');
        mountWith({ render });
        await waitFor(() => expect(render).toHaveBeenCalledOnce());
        const options = render.mock.calls[0]![1];

        act(() => options.callback('token-abc'));
        expect(getPlasmaCaptchaToken()).toBe('token-abc');
        act(() => options['error-callback']());
        expect(getPlasmaCaptchaToken()).toBe('');
    });

    test('leaving the page resets the widget and forgets its token, even when the provider is gone', async () => {
        const render = vi.fn((_container: HTMLElement, _options: CaptchaRenderOptions): number => 0);
        const reset = vi.fn(() => {
            throw new Error('Provider unloaded');
        });
        const view = mountWith({ render, reset });
        await waitFor(() => expect(state()).toBe('ready'));
        act(() => render.mock.calls[0]![1].callback('token-abc'));

        view.unmount();
        rendered = undefined;
        expect(reset).toHaveBeenCalledExactlyOnceWith(0);
        expect(getPlasmaCaptchaToken()).toBe('');
    });

    test('a widget whose page was left before the provider was ready is never drawn', async () => {
        const render = vi.fn(() => 'widget-1');
        const ready = vi.fn<(callback: () => void) => void>();
        const view = mountWith({ render, ready });
        await waitFor(() => expect(ready).toHaveBeenCalledOnce());

        view.unmount();
        rendered = undefined;
        ready.mock.calls[0]![0]();
        expect(render).not.toHaveBeenCalled();
    });

    test('draws the challenge again in the colours of the scheme the visitor switches to', async () => {
        Reflect.set(window, 'SiteConfiguration', {
            theme: { settings: {}, scheme: 'dark', schemes: ['dark', 'light'] },
        });
        const render = vi.fn((_container: HTMLElement, _options: CaptchaRenderOptions): string => 'widget-1');
        const { container } = mountWith({ render });
        const toggle = within(container).getByRole('button', { name: 'Toggle color scheme' });
        const themes = () => render.mock.calls.map(([, options]) => options.theme);
        await waitFor(() => expect(themes()).toEqual(['dark']));

        fireEvent.click(toggle);
        await waitFor(() => expect(themes()).toEqual(['dark', 'light']));
        fireEvent.click(toggle);
        await waitFor(() => expect(themes()).toEqual(['dark', 'light', 'dark']));
    });

    test('draws nothing without a site key, and only its frame in the Theme Editor preview', () => {
        const captcha = { provider: 'hcaptcha', siteKey: '  ' } as const;
        rendered = renderWithTheme(<CaptchaWidget captcha={captcha} />);
        expect(rendered.container.querySelector('.plasma-auth-captcha')).toBeNull();
        rendered.unmount();

        const host = { window, scheme: 'dark', views: {}, slots: {} } as unknown as PanelHost;
        rendered = renderWithTheme(
            <PanelHostContext value={host}>
                <CaptchaWidget captcha={{ ...captcha, siteKey: 'key' }} />
            </PanelHostContext>
        );
        expect(state()).toBe('loading');
        expect(scriptFor('hcaptcha')).toBeNull();
    });
});

describe('engine login request body', () => {
    test('adds plasma_captcha to POST /auth/login only, and only while a token exists', async () => {
        const original = http.defaults.adapter;
        const seen: {
            readonly method: string | undefined;
            readonly url: string | undefined;
            readonly data: unknown;
        }[] = [];
        const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
            seen.push({ method: config.method, url: config.url, data: config.data });

            return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
        };
        http.defaults.adapter = adapter;
        try {
            setPlasmaCaptchaToken('login-token');
            await http.post('/auth/login', { user: 'alex', password: 'secret' });
            await http.post('/auth/login/checkpoint', { authentication_code: '123456' });
            await http.post('/auth/password', { email: 'alex@example.test' });
            setPlasmaCaptchaToken('');
            await http.post('/auth/login', { user: 'alex', password: 'secret' });
        } finally {
            if (original === undefined) Reflect.deleteProperty(http.defaults, 'adapter');
            else http.defaults.adapter = original;
        }

        expect(seen.map((entry) => `${entry.method ?? ''} ${entry.url ?? ''}`)).toEqual([
            'post /auth/login',
            'post /auth/login/checkpoint',
            'post /auth/password',
            'post /auth/login',
        ]);
        expect(JSON.parse(String(seen[0]?.data))).toEqual({
            user: 'alex',
            password: 'secret',
            plasma_captcha: 'login-token',
        });
        expect(JSON.parse(String(seen[1]?.data))).toEqual({ authentication_code: '123456' });
        expect(JSON.parse(String(seen[2]?.data))).toEqual({ email: 'alex@example.test' });
        expect(JSON.parse(String(seen[3]?.data))).toEqual({ user: 'alex', password: 'secret' });
    });
});
