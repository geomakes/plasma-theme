import { vi } from 'vitest';
import { defineTheme, type FieldModel, type LoginFormModel } from '@pterodactyl/sdk/theme';
import { authViews } from './index';

/** Only for tests: the auth area's views as a theme layer, without the rest of src/theme.tsx. */
export const authThemes = [defineTheme({ views: authViews })];

/** The test runtime reads the theme settings from `window.SiteConfiguration.theme.settings`. */
export function setThemeSettings(settings: Readonly<Record<string, unknown>>): void {
    Reflect.set(window, 'SiteConfiguration', { theme: { settings } });
}

export function clearThemeSettings(): void {
    Reflect.deleteProperty(window, 'SiteConfiguration');
}

export interface FetchReply {
    readonly status?: number;
    readonly body?: unknown;
}

export interface FetchStub {
    readonly calls: string[];
}

/**
 * Replaces global fetch with a router over URL substrings. Unknown URLs answer `{ data: [] }` so the
 * optional OAuth block and an un-stubbed gallery both behave as "nothing to show".
 */
export function installFetch(replies: Readonly<Record<string, FetchReply>> = {}): FetchStub {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (input: unknown) => {
        const url = String(input);
        calls.push(url);
        const key = Object.keys(replies).find((prefix) => url.includes(prefix));
        const reply = key === undefined ? undefined : replies[key];
        const status = reply?.status ?? 200;
        const body = reply?.body ?? { data: [] };

        return { ok: status >= 200 && status < 300, status, json: async () => body };
    });
    vi.stubGlobal('fetch', fetchMock);

    return { calls };
}

const noop = (): void => {};

export function plainField(
    name: string,
    attributes: { readonly type?: 'text' | 'email' | 'password'; readonly autoComplete?: string } = {}
): FieldModel {
    return {
        fieldProps: { name, ...attributes, value: '', onChange: noop, onBlur: noop },
        setValue: noop,
        error: null,
    };
}

/** A complete LoginFormModel with engine-shaped fields, for cases the classic fixtures do not cover. */
export function loginModel(overrides: Partial<LoginFormModel> = {}): LoginFormModel {
    return {
        fields: {
            username: plainField('username', { type: 'text', autoComplete: 'username' }),
            password: plainField('password', { type: 'password', autoComplete: 'current-password' }),
        },
        submit: noop,
        canSubmit: true,
        submitting: false,
        Captcha: null,
        forgotPassword: { to: '/auth/password' },
        route: { pathname: '/auth/login', search: {}, params: {} },
        ...overrides,
    };
}
