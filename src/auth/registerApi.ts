import { http } from '@pterodactyl/sdk';
import { rootPath } from '../core/api/endpoints';
import { isRecord } from '../core/records';

/*
 * `POST /plasma/register` (public, session + CSRF): RegisterController::store. The panel's axios
 * instance `http` reads the XSRF-TOKEN cookie into X-XSRF-TOKEN; the cookie is fetched first the
 * way the engine does for login (`/sanctum/csrf-cookie`).
 */

export interface RegisterPayload {
    readonly email: string;
    readonly username: string;
    readonly name_first: string;
    readonly name_last: string;
    readonly password: string;
    readonly password_confirmation: string;
    readonly plasma_captcha?: string;
}

/**
 * Returns the server's neutral confirmation message. When the response carries no message the
 * caller's translated fallback is used; a 422 or a network failure throws the axios error.
 */
export async function registerAccount(payload: RegisterPayload, fallbackMessage: string): Promise<string> {
    await http.get('/sanctum/csrf-cookie');
    const response = await http.post<unknown>(rootPath('register'), payload);
    const data: unknown = response.data;
    const message = isRecord(data) ? data.message : undefined;

    return typeof message === 'string' && message !== '' ? message : fallbackMessage;
}
