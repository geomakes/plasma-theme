import { http } from '@pterodactyl/sdk';
import { stripTrailingSlashes } from '../core/paths';
import { isRecord } from '../core/records';
import { getPlasmaCaptchaToken } from './captchaStore';

/*
 * The engine submits the login form as a JSON body built from its model
 * (`{ user, password, 'g-recaptcha-response' }`), so a hidden input is not serialized. This request
 * interceptor adds the Plasma token to that body, the way the backend LoginCaptchaGate reads it
 * (`plasma_captcha`, app/Captcha/CaptchaVerifier.php:22). The register form includes it directly.
 */

export const PLASMA_CAPTCHA_FIELD = 'plasma_captcha';

/** Returns the body with the Plasma token when there is one and the body is a JSON object. */
export function withCaptchaToken(body: unknown, token: string): unknown {
    if (token === '' || !isRecord(body)) return body;

    return { ...body, [PLASMA_CAPTCHA_FIELD]: token };
}

function isLoginRequest(url: string): boolean {
    const path = stripTrailingSlashes(url.split('?')[0] ?? '');

    return path === '/auth/login' || path.endsWith('/auth/login');
}

let installed = false;

/** Installs the request interceptor once; the token store makes it a no-op while no captcha is set. */
export function installPlasmaCaptchaInterceptor(): void {
    if (installed) return;
    installed = true;

    http.interceptors.request.use((config) => {
        if (config.method?.toLowerCase() !== 'post' || typeof config.url !== 'string') return config;
        if (!isLoginRequest(config.url)) return config;

        const body = withCaptchaToken(config.data, getPlasmaCaptchaToken());
        if (body !== config.data) config.data = body;

        return config;
    });
}
