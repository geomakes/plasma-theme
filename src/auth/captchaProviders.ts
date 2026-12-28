import type { CaptchaProvider } from '../core/config';
import { isRecord } from '../core/records';

/*
 * The three captcha providers of the Plasma settings. Each exposes a global object with `render`,
 * `reset` and (for Google) `ready`; the script is shared by every mount and loaded once. The
 * callbacks are the documented explicit-render ones (`callback`, `expired-callback`, `error-callback`).
 */

export type CaptchaProviderName = Exclude<CaptchaProvider, 'none'>;

export interface CaptchaRenderOptions {
    readonly sitekey: string;
    readonly theme: 'dark' | 'light';
    readonly callback: (token: string) => void;
    readonly 'expired-callback': () => void;
    readonly 'error-callback': () => void;
}

export interface CaptchaApi {
    render(container: HTMLElement, options: CaptchaRenderOptions): string | number;
    reset?(widgetId: string | number): void;
    ready?(callback: () => void): void;
}

interface ProviderDefinition {
    readonly globalName: string;
    readonly scriptUrl: string;
    readonly callbackName: string;
}

const DEFINITIONS: Record<CaptchaProviderName, ProviderDefinition> = {
    cloudflare_turnstile: {
        globalName: 'turnstile',
        scriptUrl: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
        callbackName: '__plasmaTurnstileOnload',
    },
    google_recaptcha: {
        globalName: 'grecaptcha',
        scriptUrl: 'https://www.google.com/recaptcha/api.js?render=explicit',
        callbackName: '__plasmaRecaptchaOnload',
    },
    hcaptcha: {
        globalName: 'hcaptcha',
        scriptUrl: 'https://js.hcaptcha.com/1/api.js?render=explicit',
        callbackName: '__plasmaHCaptchaOnload',
    },
};

const SCRIPT_TIMEOUT_MS = 15_000;
const pending = new Map<CaptchaProviderName, Promise<CaptchaApi>>();

function isCaptchaApi(value: unknown): value is CaptchaApi {
    return (
        isRecord(value) &&
        typeof value.render === 'function' &&
        (value.reset === undefined || typeof value.reset === 'function') &&
        (value.ready === undefined || typeof value.ready === 'function')
    );
}

/** The provider's global API once its script has loaded, else null. */
export function getCaptchaApi(provider: CaptchaProviderName): CaptchaApi | null {
    const value: unknown = Reflect.get(window, DEFINITIONS[provider].globalName);

    return isCaptchaApi(value) ? value : null;
}

/**
 * Loads the provider's script when its global is not there yet. Resolves once the script's onload
 * callback ran. Aborting (component unmount) clears the timeout and the callback, so a blocked
 * provider cannot leave a timer or a global behind; the next mount starts cleanly.
 */
export function loadCaptchaProvider(provider: CaptchaProviderName, signal?: AbortSignal): Promise<CaptchaApi> {
    const available = getCaptchaApi(provider);
    if (available !== null) return Promise.resolve(available);

    const inFlight = pending.get(provider);
    if (inFlight !== undefined) return inFlight;

    const definition = DEFINITIONS[provider];
    const promise = new Promise<CaptchaApi>((resolve, reject) => {
        let timeoutId: number | undefined;

        function abandon(): void {
            if (timeoutId !== undefined) window.clearTimeout(timeoutId);
            Reflect.deleteProperty(window, definition.callbackName);
            signal?.removeEventListener('abort', onAbort);
        }

        function fail(message: string): void {
            abandon();
            pending.delete(provider);
            reject(new Error(message));
        }

        function onAbort(): void {
            fail(`Loading the ${provider} captcha was cancelled.`);
        }

        if (signal?.aborted) {
            fail(`Loading the ${provider} captcha was cancelled.`);

            return;
        }

        signal?.addEventListener('abort', onAbort, { once: true });
        timeoutId = window.setTimeout(() => {
            fail(`Loading the ${provider} captcha timed out.`);
        }, SCRIPT_TIMEOUT_MS);

        Reflect.set(window, definition.callbackName, () => {
            abandon();
            const loaded = getCaptchaApi(provider);
            if (loaded === null) reject(new Error(`The ${provider} captcha script loaded without its API.`));
            else resolve(loaded);
        });

        const script = document.createElement('script');
        script.src = `${definition.scriptUrl}&onload=${definition.callbackName}`;
        script.async = true;
        script.defer = true;
        script.dataset.plasmaCaptcha = provider;
        script.addEventListener(
            'error',
            () => {
                script.remove();
                fail(`Could not load the ${provider} captcha script.`);
            },
            { once: true }
        );
        document.head.appendChild(script);
    });

    pending.set(provider, promise);
    void promise.catch(() => {
        if (pending.get(provider) === promise) pending.delete(provider);
    });

    return promise;
}
