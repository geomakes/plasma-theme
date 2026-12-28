import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const CALLBACK = '__plasmaHCaptchaOnload';
const api = { render: () => 'widget' };

// The module remembers a script it loaded, as the page does; every test starts on a fresh page.
let getCaptchaApi: typeof import('./captchaProviders').getCaptchaApi;
let loadCaptchaProvider: typeof import('./captchaProviders').loadCaptchaProvider;

beforeEach(async () => {
    vi.resetModules();
    ({ getCaptchaApi, loadCaptchaProvider } = await import('./captchaProviders'));
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    for (const name of ['hcaptcha', 'turnstile', 'grecaptcha', CALLBACK]) Reflect.deleteProperty(window, name);
    document.head.querySelectorAll('script[data-plasma-captcha]').forEach((script) => script.remove());
});

const scripts = () => [...document.head.querySelectorAll<HTMLScriptElement>('script[data-plasma-captcha]')];

/** What the provider's script does once it ran: publish its API and call the onload callback. */
function finishLoading(globalValue: unknown): void {
    Reflect.set(window, 'hcaptcha', globalValue);
    (Reflect.get(window, CALLBACK) as () => void)();
}

describe('getCaptchaApi', () => {
    test.each([
        ['cloudflare_turnstile', 'turnstile'],
        ['google_recaptcha', 'grecaptcha'],
        ['hcaptcha', 'hcaptcha'],
    ] as const)('%s is read from window.%s', (provider, globalName) => {
        expect(getCaptchaApi(provider)).toBeNull();
        Reflect.set(window, globalName, api);
        expect(getCaptchaApi(provider)).toBe(api);
    });

    test.each([
        ['nothing', undefined],
        ['no render', {}],
        ['a reset that is no function', { ...api, reset: 1 }],
        ['a ready that is no function', { ...api, ready: 1 }],
    ])('a global with %s is not the API yet', (_case, value) => {
        Reflect.set(window, 'hcaptcha', value);

        expect(getCaptchaApi('hcaptcha')).toBeNull();
    });
});

describe('loadCaptchaProvider', () => {
    test('uses the API that is already there without loading a script', async () => {
        Reflect.set(window, 'hcaptcha', api);

        await expect(loadCaptchaProvider('hcaptcha')).resolves.toBe(api);
        expect(scripts()).toEqual([]);
    });

    test('loads one script for simultaneous mounts and resolves with its API', async () => {
        const first = loadCaptchaProvider('hcaptcha');
        const second = loadCaptchaProvider('hcaptcha');

        expect(scripts().map((script) => script.src)).toEqual([
            `https://js.hcaptcha.com/1/api.js?render=explicit&onload=${CALLBACK}`,
        ]);
        finishLoading(api);
        await expect(first).resolves.toBe(api);
        await expect(second).resolves.toBe(api);
        expect(Reflect.has(window, CALLBACK)).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });

    test.each([
        [
            'cloudflare_turnstile',
            'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__plasmaTurnstileOnload',
        ],
        ['google_recaptcha', 'https://www.google.com/recaptcha/api.js?render=explicit&onload=__plasmaRecaptchaOnload'],
    ] as const)('loads %s from its own address without blocking the page', async (provider, src) => {
        const controller = new AbortController();
        const load = loadCaptchaProvider(provider, controller.signal);

        expect(scripts().map((script) => [script.src, script.async, script.defer])).toEqual([[src, true, true]]);
        controller.abort();
        await expect(load).rejects.toThrow(`Loading the ${provider} captcha was cancelled.`);
    });

    test('accepts an API with its optional functions', () => {
        const complete = { ...api, reset: () => undefined, ready: () => undefined };
        Reflect.set(window, 'hcaptcha', complete);

        expect(getCaptchaApi('hcaptcha')).toBe(complete);
    });

    test('rejects when the script ran without publishing its API, and the next try starts over', async () => {
        const broken = loadCaptchaProvider('hcaptcha');
        finishLoading(undefined);
        await expect(broken).rejects.toThrow('The hcaptcha captcha script loaded without its API.');

        const retry = loadCaptchaProvider('hcaptcha');
        expect(scripts()).toHaveLength(2);
        finishLoading(api);
        await expect(retry).resolves.toBe(api);
    });

    test('gives up after fifteen seconds', async () => {
        const blocked = loadCaptchaProvider('hcaptcha');
        const outcome = expect(blocked).rejects.toThrow('Loading the hcaptcha captcha timed out.');

        vi.advanceTimersByTime(14_999);
        expect(Reflect.has(window, CALLBACK)).toBe(true);
        vi.advanceTimersByTime(1);
        await outcome;
        expect(Reflect.has(window, CALLBACK)).toBe(false);
    });

    test('a script that cannot be fetched is removed and reported', async () => {
        const failed = loadCaptchaProvider('hcaptcha');
        scripts()[0]!.dispatchEvent(new Event('error'));

        await expect(failed).rejects.toThrow('Could not load the hcaptcha captcha script.');
        expect(scripts()).toEqual([]);
        expect(vi.getTimerCount()).toBe(0);
    });

    test('leaving the page cancels the load and leaves no timer or global behind', async () => {
        const controller = new AbortController();
        const cancelled = loadCaptchaProvider('hcaptcha', controller.signal);
        controller.abort();

        await expect(cancelled).rejects.toThrow('Loading the hcaptcha captcha was cancelled.');
        expect(Reflect.has(window, CALLBACK)).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });

    test('a page that already left loads nothing', async () => {
        await expect(loadCaptchaProvider('hcaptcha', AbortSignal.abort())).rejects.toThrow('was cancelled');
        expect(scripts()).toEqual([]);
    });
});
