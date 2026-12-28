import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useT } from '../i18n';
import type { CaptchaOptions } from '../core/config';
import { loadCaptchaProvider, type CaptchaApi, type CaptchaProviderName } from './captchaProviders';
import {
    getPlasmaCaptchaToken,
    registerPlasmaCaptchaReset,
    setPlasmaCaptchaToken,
    subscribePlasmaCaptchaToken,
} from './captchaStore';
import { authTextButtonClass } from './styles';
import { usePanelHost, useTheme } from '../core/panelHost';

export interface CaptchaWidgetProps {
    readonly captcha: CaptchaOptions;
}

type CaptchaStatus = 'loading' | 'ready' | 'error';

const PROVIDER_LABEL: Record<CaptchaProviderName, string> = {
    cloudflare_turnstile: 'Cloudflare Turnstile',
    google_recaptcha: 'Google reCAPTCHA',
    hcaptcha: 'hCaptcha',
};

/**
 * The Plasma captcha widget (settings `captcha_provider` + `captcha_site_key`). It loads the
 * provider's explicit-render script, renders the challenge, and mirrors its token into the hidden
 * `plasma_captcha` input and the module store the login interceptor reads. The panel's own reCAPTCHA
 * (`model.Captcha`) is a separate component with its own DOM, so both can be mounted together
 * without sharing ids. With no site key it renders nothing.
 */
export function CaptchaWidget({ captcha }: CaptchaWidgetProps) {
    const { t } = useT('login');
    const { provider, siteKey } = captcha;
    const box = useRef<HTMLDivElement>(null);
    const widgetId = useRef<string | number | null>(null);
    const boxId = useId();
    const { scheme } = useTheme();
    const widgetTheme: 'dark' | 'light' = scheme === 'light' ? 'light' : 'dark';
    const [attempt, setAttempt] = useState(0);
    const [status, setStatus] = useState<CaptchaStatus>('loading');
    const previewed = usePanelHost() !== null;
    const token = useSyncExternalStore(subscribePlasmaCaptchaToken, getPlasmaCaptchaToken, getPlasmaCaptchaToken);

    useEffect(() => {
        const container = box.current;
        if (siteKey.trim() === '' || container === null || previewed) return undefined;

        const controller = new AbortController();
        let cancelled = false;
        let api: CaptchaApi | null = null;
        setStatus('loading');

        void loadCaptchaProvider(provider, controller.signal).then(
            (loaded) => {
                api = loaded;
                if (cancelled) return;

                const render = () => {
                    if (cancelled) return;
                    try {
                        container.replaceChildren();
                        const id = loaded.render(container, {
                            sitekey: siteKey,
                            theme: widgetTheme,
                            callback: (value: string) => {
                                setPlasmaCaptchaToken(value);
                                setStatus('ready');
                            },
                            'expired-callback': () => setPlasmaCaptchaToken(''),
                            'error-callback': () => setPlasmaCaptchaToken(''),
                        });
                        widgetId.current = id;
                        setStatus('ready');
                        registerPlasmaCaptchaReset(() => {
                            loaded.reset?.(id);
                            setPlasmaCaptchaToken('');
                        });
                    } catch {
                        setStatus('error');
                    }
                };

                if (typeof loaded.ready === 'function') loaded.ready(render);
                else render();
            },
            () => {
                if (!cancelled) setStatus('error');
            }
        );

        return () => {
            cancelled = true;
            controller.abort();
            registerPlasmaCaptchaReset(null);
            const id = widgetId.current;
            widgetId.current = null;
            if (id !== null && api?.reset !== undefined) {
                try {
                    api.reset(id);
                } catch {
                    // The provider script may already be gone during teardown.
                }
            }
            setPlasmaCaptchaToken('');
        };
    }, [attempt, provider, siteKey, widgetTheme]);

    if (siteKey.trim() === '') return null;

    return (
        <div
            className='plasma-auth-captcha flex flex-col gap-sm'
            data-plasma-captcha={provider}
            data-plasma-captcha-state={status}
        >
            <div ref={box} id={boxId} className='plasma-auth-captcha-box' />
            {status === 'loading' && (
                <p
                    className='plasma-auth-captcha-note font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    role='status'
                >
                    {t('captcha_loading', { provider: PROVIDER_LABEL[provider] })}
                </p>
            )}
            {status === 'error' && (
                <div className='plasma-auth-captcha-error flex flex-col items-start gap-xs' role='alert'>
                    <p className='font-body text-body-sm text-light-error dark:text-dark-error'>{t('captcha_error')}</p>
                    <button
                        type='button'
                        className={authTextButtonClass}
                        onClick={() => setAttempt((current) => current + 1)}
                    >
                        {t('try_again')}
                    </button>
                </div>
            )}
            <input type='hidden' name='plasma_captcha' value={token} />
        </div>
    );
}
