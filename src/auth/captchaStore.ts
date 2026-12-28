/*
 * The token of the Plasma captcha widget for the auth forms (field `plasma_captcha`; backend
 * app/Captcha/CaptchaVerifier.php). A module store because the engine builds the login request body
 * from its model, not from the form's inputs: captchaInterceptor reads the token from here and the
 * widget's hidden input mirrors it for native form data.
 */

let token = '';
let resetHandler: (() => void) | null = null;
const listeners = new Set<() => void>();

function notify(): void {
    listeners.forEach((listener) => listener());
}

export function getPlasmaCaptchaToken(): string {
    return token;
}

export function subscribePlasmaCaptchaToken(listener: () => void): () => void {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

export function setPlasmaCaptchaToken(value: string): void {
    if (value === token) return;
    token = value;
    notify();
}

/** The mounted widget registers how to clear itself; `null` when it unmounts. */
export function registerPlasmaCaptchaReset(handler: (() => void) | null): void {
    resetHandler = handler;
}

/**
 * Clears the token and resets the mounted widget. Captcha tokens are single use, so a submit that
 * reached the server needs a fresh challenge before the next try.
 */
export function resetPlasmaCaptcha(): void {
    resetHandler?.();
    setPlasmaCaptchaToken('');
}
