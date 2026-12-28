export type { SecretForm } from './editorModel';
import type { ProviderPayload, ProviderSettingData, ThemePayload, ThemeSettingData } from './editorApi';
import {
    DEFAULT_THEME_FORM,
    PROVIDER_DEFAULTS,
    PROVIDER_FORM_KEYS,
    SECRET_KEYS,
    SECRET_MASK,
    THEME_KEYS,
    isProviderFormKey,
    isProviderNumber,
    isThemeImageKey,
    isThemeKey,
    type ProviderFieldKey,
    type ProviderForm,
    type SecretForm,
    type SecretKey,
    type ThemeForm,
    type ThemeImageKey,
} from './editorModel';

/*
 * The editor's form shapes and their conversions to and from the Panel's payloads. Keeping every
 * conversion here means a tab never has to know whether the API speaks strings, numbers or nulls.
 */

export interface EditorSnapshot {
    readonly provider: ProviderForm;
    readonly theme: ThemeForm;
}

export type SecretConfigured = Record<SecretKey, boolean>;

/** The draft and change callbacks shared by the five settings tabs (General, Site, Theme, Components, OAuth). */
export interface SettingsTabProps {
    readonly provider: ProviderForm;
    readonly theme: ThemeForm;
    readonly secrets: SecretForm;
    readonly secretConfigured: SecretConfigured;
    readonly onProvider: (key: ProviderFieldKey, value: string | boolean) => void;
    readonly onSecret: (key: SecretKey, value: string) => void;
    readonly onTheme: (patch: Partial<ThemeForm>) => void;
    /** Uploads by key; `null` removes the image. Rejects after reporting the error itself. */
    readonly onImage: (key: ThemeImageKey, file: File | null) => Promise<void>;
}

export function emptySecretForm(): SecretForm {
    return { billing_api_key: '', billing_api_identifier: '', billing_api_secret: '', captcha_secret_key: '' };
}

export function secretConfiguredFromSettings(settings: readonly ProviderSettingData[]): SecretConfigured {
    const configured: SecretConfigured = {
        billing_api_key: false,
        billing_api_identifier: false,
        billing_api_secret: false,
        captcha_secret_key: false,
    };

    for (const setting of settings) {
        if (isSecretKey(setting.input)) configured[setting.input] = setting.value === SECRET_MASK;
    }

    return configured;
}

const SECRET_KEY_SET: ReadonlySet<string> = new Set(SECRET_KEYS);

export function isSecretKey(value: string): value is SecretKey {
    return SECRET_KEY_SET.has(value);
}

/** Builds the editable provider form from the settings schema the Panel returns. */
export function providerFormFromSettings(settings: readonly ProviderSettingData[]): ProviderForm {
    const form: ProviderForm = { ...PROVIDER_DEFAULTS };

    for (const setting of settings) {
        if (!isProviderFormKey(setting.input)) continue;
        const fallback = PROVIDER_DEFAULTS[setting.input];

        form[setting.input] = typeof fallback === 'boolean' ? setting.value === true : String(setting.value ?? '');
    }

    return form;
}

/**
 * Theme settings as the editor form expects them. `value` wins, `default` fills a missing value,
 * and anything unusable keeps `base` (the manifest defaults) rather than rendering an empty field.
 */
export function themeFormFromSettings(
    settings: readonly ThemeSettingData[],
    base: ThemeForm = DEFAULT_THEME_FORM
): ThemeForm {
    return mergeThemeSettings(settings, base, 'value');
}

function mergeThemeSettings(
    settings: readonly ThemeSettingData[],
    base: ThemeForm,
    source: 'value' | 'default'
): ThemeForm {
    const form: ThemeForm = { ...base };

    for (const setting of settings) {
        const key: string = setting.key;
        if (!isThemeKey(key)) continue;

        const raw =
            source === 'value' && setting.value !== null && setting.value !== undefined
                ? setting.value
                : setting.default;
        const value = raw === null || raw === undefined ? base[key] : raw;

        if (setting.type === 'image') {
            form[key] = typeof value === 'string' && value !== '' ? value : null;
        } else if (setting.type === 'number') {
            const numeric = Number(value);
            const fallback = Number(base[key]);

            form[key] = Number.isFinite(numeric) ? numeric : Number.isFinite(fallback) ? fallback : 0;
        } else if (setting.type === 'toggle') {
            form[key] = value === true || value === '1' || value === 1;
        } else {
            form[key] =
                typeof value === 'string' ? value : typeof value === 'number' ? String(value) : String(base[key] ?? '');
        }
    }

    return form;
}

/** Values the PATCH extension-settings payload carries: typed numbers, booleans and strings. */
export function providerPayloadFromForm(form: ProviderForm): ProviderPayload {
    const payload: Record<string, string | number | boolean> = {};

    for (const key of PROVIDER_FORM_KEYS) {
        const value = form[key];

        if (typeof PROVIDER_DEFAULTS[key] === 'boolean') payload[key] = value === true;
        else if (isProviderNumber(key)) payload[key] = Number(value);
        else payload[key] = String(value ?? '');
    }

    return payload;
}

/**
 * Only secrets the administrator actually typed are sent. A blank field is omitted, so the Panel
 * keeps the stored value; a masked value is never placed into the form in the first place.
 */
export function secretPayloadFromForm(form: SecretForm): Readonly<Record<string, string>> {
    const payload: Record<string, string> = {};

    for (const key of SECRET_KEYS) {
        const value = form[key].trim();
        if (value !== '') payload[key] = value;
    }

    return payload;
}

/** Values the PATCH theme-settings payload carries: every non-image theme setting. */
export function themePayloadFromForm(form: ThemeForm): ThemePayload {
    const payload: Record<string, string | number | boolean> = {};

    for (const key of THEME_KEYS) {
        if (isThemeImageKey(key)) continue;
        const value = form[key];
        if (typeof DEFAULT_THEME_FORM[key] === 'boolean') payload[key] = value === true;
        else if (typeof DEFAULT_THEME_FORM[key] === 'number') payload[key] = Number(value);
        else payload[key] = String(value ?? '').trim();
    }

    return payload;
}

export function sameSnapshot(left: EditorSnapshot, right: EditorSnapshot): boolean {
    return (
        PROVIDER_FORM_KEYS.every((key) => left.provider[key] === right.provider[key]) &&
        THEME_KEYS.every((key) => left.theme[key] === right.theme[key])
    );
}
