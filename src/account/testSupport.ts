import { vi } from 'vitest';
import type { ChangeEvent } from 'react';
import type {
    AccountAvatarModel,
    AccountEmailModel,
    AccountPasswordModel,
    AccountTwoFactorModel,
    ApiKeyCreateModel,
    ApiKeyItem,
    ApiKeyListModel,
    FieldModel,
    PageStatusModel,
    SshKeyCreateModel,
    SshKeyItem,
    SshKeyListModel,
} from '@pterodactyl/sdk/theme';

/*
 * Model builders for the account specs. The real engine fixtures (from the Panel's classic views,
 * registered by the SDK testing runtime) cover the default state of every subview; these builders
 * fill in spies and states the fixtures do not have (submitting, selected files, open dialogs, a
 * concrete removal call).
 */

const noop = (): void => {};

export interface FieldAttributes {
    readonly type?: 'text' | 'email' | 'password';
    readonly autoComplete?: string;
    readonly inputMode?: 'numeric';
    readonly pattern?: string;
    readonly disabled?: boolean;
}

export interface FieldOptions {
    readonly value?: string | undefined;
    readonly attributes?: FieldAttributes | undefined;
    readonly error?: string | null | undefined;
    readonly onChange?: ((event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void) | undefined;
}

export function field(name: string, options: FieldOptions = {}): FieldModel {
    const { value = '', attributes = {}, error = null, onChange = noop } = options;

    return {
        fieldProps: { name, ...attributes, value, onChange, onBlur: noop },
        setValue: noop,
        error,
    };
}

export function passwordModel(
    overrides: Partial<Omit<AccountPasswordModel, 'fields'>> & {
        readonly values?: { readonly current?: string; readonly password?: string; readonly confirmPassword?: string };
        readonly errors?: { readonly current?: string; readonly password?: string; readonly confirmPassword?: string };
        readonly onChange?: FieldModel['fieldProps']['onChange'];
    } = {}
): AccountPasswordModel {
    const { values = {}, errors = {}, onChange, ...rest } = overrides;

    return {
        fields: {
            current: field('current', {
                value: values.current ?? '',
                attributes: { type: 'password' },
                error: errors.current ?? null,
                onChange,
            }),
            password: field('password', {
                value: values.password ?? '',
                attributes: { type: 'password' },
                error: errors.password ?? null,
                onChange,
            }),
            confirmPassword: field('confirmPassword', {
                value: values.confirmPassword ?? '',
                attributes: { type: 'password' },
                error: errors.confirmPassword ?? null,
                onChange,
            }),
        },
        submit: noop,
        canSubmit: true,
        submitting: false,
        ...rest,
    };
}

export function emailModel(
    overrides: Partial<Omit<AccountEmailModel, 'fields'>> & {
        readonly email?: string;
        readonly password?: string;
        readonly emailError?: string;
        readonly passwordError?: string;
        readonly onChange?: FieldModel['fieldProps']['onChange'];
    } = {}
): AccountEmailModel {
    const { email = 'alex@example.test', password = '', emailError, passwordError, onChange, ...rest } = overrides;

    return {
        fields: {
            email: field('email', { value: email, attributes: { type: 'email' }, error: emailError ?? null, onChange }),
            password: field('password', {
                value: password,
                attributes: { type: 'password' },
                error: passwordError ?? null,
                onChange,
            }),
        },
        submit: noop,
        canSubmit: true,
        submitting: false,
        ...rest,
    };
}

export function avatarModel(overrides: Partial<AccountAvatarModel> = {}): AccountAvatarModel {
    return {
        uuid: '11111111-1111-4111-8111-111111111111',
        avatar: 'https://cdn.example.test/avatar.png',
        selected: null,
        preview: 'https://cdn.example.test/avatar.png',
        accept: 'image/png,image/jpeg,image/svg+xml,image/webp,image/avif,image/x-icon',
        select: noop,
        submit: noop,
        remove: noop,
        canSubmit: false,
        submitting: false,
        ...overrides,
    };
}

export function twoFactorModel(overrides: Partial<AccountTwoFactorModel> = {}): AccountTwoFactorModel {
    const submitSetup = vi.fn();
    const submitDisable = vi.fn();
    const base: AccountTwoFactorModel = {
        enabled: false,
        dialog: null,
        openDialog: noop,
        closeDialog: noop,
        setup: {
            fields: {
                code: field('code', {
                    attributes: { type: 'text', inputMode: 'numeric', autoComplete: 'one-time-code' },
                }),
                password: field('password', { attributes: { type: 'password', autoComplete: 'current-password' } }),
            },
            submit: submitSetup,
            canSubmit: false,
            submitting: false,
            secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
            qrCode: 'otpauth://totp/Plasma:alex%40example.test?secret=JBSWY3DPEHPK3PXP&issuer=Plasma',
            error: null,
            retry: noop,
        },
        disable: {
            fields: {
                password: field('password', {
                    value: 'hunter2',
                    attributes: { type: 'password', autoComplete: 'current-password' },
                }),
            },
            submit: submitDisable,
            canSubmit: true,
            submitting: false,
        },
        recoveryTokens: [],
        dismissRecoveryTokens: noop,
    };

    return { ...base, ...overrides };
}

export const SAMPLE_KEYS: readonly ApiKeyItem[] = [
    {
        identifier: 'ptlc_7hX2kQ9vLm',
        description: 'Deploy script',
        allowedIps: ['203.0.113.10'],
        lastUsedAt: '2026-10-11T18:24:00Z',
        createdAt: '2026-03-02T09:15:00Z',
    },
    {
        identifier: 'ptlc_c4Rt8bZ1Yw',
        description: 'Home Assistant',
        allowedIps: [],
        lastUsedAt: null,
        createdAt: '2026-08-19T21:40:00Z',
    },
];

export function apiKeyListModel(overrides: Partial<ApiKeyListModel> = {}): ApiKeyListModel {
    return {
        keys: SAMPLE_KEYS,
        loading: false,
        deleting: false,
        remove: async () => {},
        ...overrides,
    };
}

export function apiKeyCreateModel(overrides: Partial<ApiKeyCreateModel> = {}): ApiKeyCreateModel {
    return {
        fields: {
            description: field('description', { attributes: { type: 'text' } }),
            allowedIps: field('allowedIps'),
        },
        submit: noop,
        canSubmit: true,
        submitting: false,
        createdKey: null,
        dismissCreatedKey: noop,
        ...overrides,
    };
}

export const SAMPLE_SSH_KEYS: readonly SshKeyItem[] = [
    { name: 'Laptop', fingerprint: 'W1kFq9n8Zt2c6Vb0RkM5yXo3sLe7uPj4hAdGiQ', createdAt: '2026-02-14T10:05:00Z' },
    { name: 'Build server', fingerprint: 'k3Nf8Qz2Lx7Wc1Vy5Rb9Tm4Hs6Ju0Pe2Ga8DiO', createdAt: '2026-09-30T16:42:00Z' },
];

export function sshKeyListModel(overrides: Partial<SshKeyListModel> = {}): SshKeyListModel {
    return {
        keys: SAMPLE_SSH_KEYS,
        loading: false,
        remove: async () => {},
        ...overrides,
    };
}

export function sshKeyCreateModel(overrides: Partial<SshKeyCreateModel> = {}): SshKeyCreateModel {
    return {
        fields: {
            name: field('name', { attributes: { type: 'text' } }),
            publicKey: field('publicKey'),
        },
        submit: noop,
        canSubmit: true,
        submitting: false,
        ...overrides,
    };
}

export function pageStatusModel(overrides: Partial<PageStatusModel> = {}): PageStatusModel {
    return { loading: false, error: null, retry: noop, ...overrides };
}

/** A promise whose settlement the test controls, to observe a pending removal. */
export function deferred(): { readonly promise: Promise<void>; readonly resolve: () => void } {
    let resolve: () => void = noop;
    const promise = new Promise<void>((done) => {
        resolve = done;
    });

    return { promise, resolve };
}
