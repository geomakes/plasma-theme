import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ChangeEvent } from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { defineTheme, type AccountPasswordModel, type FieldModel } from '@pterodactyl/sdk/theme';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { accountViews } from './index';
import { resetTestLocale, setTestLocale } from './testI18n';
import {
    apiKeyCreateModel,
    apiKeyListModel,
    avatarModel,
    deferred,
    emailModel,
    field,
    passwordModel,
    sshKeyCreateModel,
    sshKeyListModel,
    twoFactorModel,
} from './testSupport';

vi.mock('../i18n', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../i18n')>();
    const { useTestT } = await import('./testI18n');

    return { ...actual, useT: useTestT };
});

const copyText = vi.hoisted(() => vi.fn(async (_text: string) => true));

vi.mock('../ui/clipboard', () => ({ copyText }));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast,
}));

const themes = [defineTheme({ views: accountViews })];
let rendered: RenderedView | undefined;

beforeAll(async () => {
    await preloadTheme(themes);
}, 120_000);

beforeEach(() => {
    resetTestLocale();
    copyText.mockClear();
    toast.success.mockClear();
    toast.error.mockClear();
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
});

/** A password model whose fields keep the values the controls write, so generated values can be read back. */
function editablePasswordModel(): {
    readonly model: AccountPasswordModel;
    readonly values: { current: string; password: string; confirmPassword: string };
} {
    const values = { current: '', password: '', confirmPassword: '' };
    const editable = (name: keyof typeof values): FieldModel => {
        const base = field(name, { value: values[name], attributes: { type: 'password' } });

        return {
            ...base,
            fieldProps: {
                ...base.fieldProps,
                get value() {
                    return values[name];
                },
                onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                    values[name] = event.currentTarget.value;
                },
            },
            setValue: (value: string) => {
                values[name] = value;
            },
        };
    };
    const model = passwordModel();

    return {
        model: {
            ...model,
            fields: {
                current: editable('current'),
                password: editable('password'),
                confirmPassword: editable('confirmPassword'),
            },
        },
        values,
    };
}

describe('account.password', () => {
    test('draws the Stitch change-password card and the engine validation error', () => {
        rendered = renderView('account.password', { themes, fixture: 'invalid' });

        expect(screen.getByRole('heading', { level: 2, name: 'Change password' })).not.toBeNull();
        expect(screen.getByText('Your new password must be at least 8 characters long.')).not.toBeNull();
        expect(screen.getByText('Your new password should be at least 8 characters in length.')).not.toBeNull();

        const newPassword = screen.getByLabelText('New password');
        expect(newPassword).toHaveProperty('value', 'short');
        expect(newPassword.getAttribute('aria-invalid')).toBe('true');
        expect(screen.getByRole('button', { name: 'Update password' })).toHaveProperty('disabled', true);
    });

    test('submits the engine form and forwards edits', () => {
        const submit = vi.fn();
        const onChange = vi.fn();
        rendered = renderView('account.password', { themes, model: passwordModel({ submit, onChange }) });

        fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'old-secret' } });
        expect(onChange).toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Update password' }));
        expect(submit).toHaveBeenCalledTimes(1);
    });

    test('generates one password into both fields, reveals it and copies the generated value', async () => {
        const { model, values } = editablePasswordModel();
        rendered = renderView('account.password', { themes, model });

        expect(screen.getByRole('button', { name: 'Generate secure password' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Show new password' })).toHaveProperty('disabled', true);
        expect(screen.queryByRole('button', { name: 'Copy password' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Generate secure password' }));

        const generated = values.password;
        expect(generated.length).toBeGreaterThanOrEqual(12);
        expect(values.confirmPassword).toBe(generated);
        expect(screen.getByLabelText('New password')).toHaveProperty('value', generated);
        expect(screen.getByLabelText('New password').getAttribute('type')).toBe('text');
        expect(screen.getByRole('button', { name: 'Hide new password' }).getAttribute('aria-pressed')).toBe('true');

        fireEvent.click(screen.getByRole('button', { name: 'Hide new password' }));
        expect(screen.getByLabelText('New password').getAttribute('type')).toBe('password');
        fireEvent.click(screen.getByRole('button', { name: 'Show new password' }));
        expect(screen.getByLabelText('New password').getAttribute('type')).toBe('text');

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Copy password' }));
        });
        await waitFor(() => expect(copyText).toHaveBeenCalledWith(generated));
    });

    test('typing a password by hand hides the generated copy control again', () => {
        const { model, values } = editablePasswordModel();
        rendered = renderView('account.password', { themes, model });

        fireEvent.click(screen.getByRole('button', { name: 'Generate secure password' }));
        expect(screen.getByRole('button', { name: 'Copy password' })).not.toBeNull();

        fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'my-own-secret' } });

        expect(values.password).toBe('my-own-secret');
        expect(screen.queryByRole('button', { name: 'Copy password' })).toBeNull();
    });
});

describe('account.email', () => {
    test('draws the Stitch email card with the current address and submits', () => {
        const submit = vi.fn();
        rendered = renderView('account.email', { themes, model: emailModel({ submit }) });

        expect(screen.getByRole('heading', { level: 2, name: 'Email address' })).not.toBeNull();
        expect(screen.getByText('Keep your email up to date for notifications and account recovery.')).not.toBeNull();
        expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveProperty('value', 'alex@example.test');
        fireEvent.click(screen.getByRole('button', { name: 'Update email' }));
        expect(submit).toHaveBeenCalledTimes(1);
    });

    test('disables the submit and marks it busy while submitting', () => {
        rendered = renderView('account.email', { themes, fixture: 'submitting' });

        const button = screen.getByRole('button', { name: 'Update email' });
        expect(button).toHaveProperty('disabled', true);
        expect(button.getAttribute('aria-busy')).toBe('true');
    });
});

describe('account.avatar', () => {
    test('offers upload, saves a picked file and confirms before removing the saved photo', () => {
        const file = new File(['avatar'], 'me.png', { type: 'image/png' });
        const select = vi.fn();
        const submit = vi.fn();
        const remove = vi.fn();
        rendered = renderView('account.avatar', { themes, model: avatarModel({ select, submit, remove }) });

        expect(screen.getByRole('heading', { level: 2, name: 'Profile photo' })).not.toBeNull();
        expect(
            screen.getByText('PNG, JPEG, SVG, WebP, AVIF and ICO images up to 10 MiB are supported.')
        ).not.toBeNull();

        const input = screen.getByLabelText('Avatar file');
        const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);
        fireEvent.click(screen.getByRole('button', { name: 'Upload avatar' }));
        expect(click).toHaveBeenCalledTimes(1);

        fireEvent.change(input, { target: { files: [file] } });
        expect(select).toHaveBeenCalledWith(file);

        fireEvent.click(screen.getByRole('button', { name: 'Remove avatar' }));
        expect(screen.getByText('Remove profile photo?')).not.toBeNull();
        expect(remove).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
        expect(remove).toHaveBeenCalledTimes(1);
    });

    test('shows Save avatar for a picked file and disables removal while a file is picked', () => {
        const file = new File(['avatar'], 'me.png', { type: 'image/png' });
        const submit = vi.fn();
        rendered = renderView('account.avatar', {
            themes,
            model: avatarModel({ selected: file, preview: 'blob:preview', canSubmit: true, submit }),
        });

        expect(screen.queryByRole('button', { name: 'Upload avatar' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Remove avatar' })).toHaveProperty('disabled', true);
        fireEvent.click(screen.getByRole('button', { name: 'Save avatar' }));
        expect(submit).toHaveBeenCalledTimes(1);
    });

    test('disables removal when there is no saved photo', () => {
        rendered = renderView('account.avatar', { themes, model: avatarModel({ avatar: null, preview: null }) });

        expect(screen.getByRole('button', { name: 'Remove avatar' })).toHaveProperty('disabled', true);
    });
});

describe('account.twoFactor', () => {
    test('shows the status pill and opens the enable or disable dialog', () => {
        const openDialog = vi.fn();
        rendered = renderView('account.twoFactor', { themes, model: twoFactorModel({ openDialog }) });

        expect(screen.getByRole('heading', { level: 2, name: 'Two-step verification' })).not.toBeNull();
        const disabled = screen.getByText('Disabled');
        expect(disabled.textContent).toBe('Disabled');
        expect(disabled.children).toHaveLength(0);
        expect(disabled.querySelector('[aria-hidden="true"]')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Enable two-step' }));
        expect(openDialog).toHaveBeenCalledWith('enable');

        rendered = renderView('account.twoFactor', { themes, model: twoFactorModel({ enabled: true, openDialog }) });
        const enabled = screen.getByText('Enabled');
        expect(enabled.textContent).toBe('Enabled');
        expect(enabled.children).toHaveLength(0);
        expect(enabled.querySelector('[aria-hidden="true"]')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Disable two-step' }));
        expect(openDialog).toHaveBeenCalledWith('disable');
    });

    test('enables two-step with the QR code, secret, code and password', async () => {
        const base = twoFactorModel({ dialog: 'enable' });
        const submit = vi.fn();
        rendered = renderView('account.twoFactor', {
            themes,
            model: { ...base, setup: { ...base.setup, canSubmit: true, submit } },
        });

        const dialog = await screen.findByRole('dialog', { name: 'Enable two-step verification' });
        expect(
            await within(dialog).findByRole('img', { name: 'QR code to scan with your authenticator app' })
        ).not.toBeNull();
        expect(within(dialog).getByText('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP')).not.toBeNull();
        expect(within(dialog).getByLabelText('Verification code')).toHaveProperty('placeholder', '000000');
        expect(within(dialog).getByLabelText('Account password')).not.toBeNull();
        expect(within(dialog).getByRole('button', { name: 'Enable' })).toHaveProperty('disabled', false);

        fireEvent.click(within(dialog).getByRole('button', { name: 'Enable' }));
        expect(submit).toHaveBeenCalledTimes(1);
    });

    test('shows the QR loading state while the secret has not arrived', () => {
        const base = twoFactorModel({ dialog: 'enable' });
        rendered = renderView('account.twoFactor', {
            themes,
            model: { ...base, setup: { ...base.setup, secret: null, qrCode: null } },
        });

        const dialog = screen.getByRole('dialog', { name: 'Enable two-step verification' });
        expect(within(dialog).getByRole('status', { name: 'Loading QR code...' })).not.toBeNull();
        expect(within(dialog).queryByRole('img')).toBeNull();
        expect(within(dialog).getByRole('button', { name: 'Enable' })).toHaveProperty('disabled', true);
    });

    test('shows the setup error with a retry control instead of the QR code', () => {
        const base = twoFactorModel({ dialog: 'enable' });
        const retry = vi.fn();
        rendered = renderView('account.twoFactor', {
            themes,
            model: {
                ...base,
                setup: { ...base.setup, secret: null, qrCode: null, error: 'Unable to load the secret.', retry },
            },
        });

        const dialog = screen.getByRole('dialog', { name: 'Enable two-step verification' });
        expect(within(dialog).getByText('Unable to load the QR code.')).not.toBeNull();
        expect(within(dialog).getByText('Unable to load the secret.')).not.toBeNull();
        expect(within(dialog).queryByRole('img')).toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledTimes(1);
    });

    test('disables two-step after entering the current password', () => {
        const base = twoFactorModel({ enabled: true, dialog: 'disable' });
        const submit = vi.fn();
        rendered = renderView('account.twoFactor', {
            themes,
            model: { ...base, disable: { ...base.disable, submit } },
        });

        const dialog = screen.getByRole('dialog', { name: 'Disable two-step verification' });
        expect(within(dialog).getByLabelText('Password')).toHaveProperty('value', 'hunter2');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Disable' }));
        expect(submit).toHaveBeenCalledTimes(1);
    });

    test('shows the recovery codes once and dismisses them when done', () => {
        const dismiss = vi.fn();
        rendered = renderView('account.twoFactor', {
            themes,
            model: twoFactorModel({
                enabled: true,
                recoveryTokens: ['a1b2c3d4e5', 'f6g7h8i9j0', 'k1l2m3n4o5'],
                dismissRecoveryTokens: dismiss,
            }),
        });

        const dialog = screen.getByRole('dialog', { name: 'Two-step verification enabled' });
        expect(within(dialog).getByText(/a1b2c3d4e5\s+f6g7h8i9j0/)).not.toBeNull();
        expect(within(dialog).getByText(/k1l2m3n4o5/)).not.toBeNull();
        expect(within(dialog).getByText('These codes will not be shown again.')).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
        expect(dismiss).toHaveBeenCalledTimes(1);
    });

    test('speaks Spanish on the two-step card', () => {
        setTestLocale('es');
        rendered = renderView('account.twoFactor', { themes, fixture: 'enabled' });

        expect(screen.getByRole('heading', { level: 2, name: 'Autenticación en dos pasos' })).not.toBeNull();
        expect(screen.getByText('Activado')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Desactivar dos pasos' })).not.toBeNull();
    });
});

describe('account.apiKeys.create', () => {
    test('shows the engine description error and disables the submit', () => {
        rendered = renderView('account.apiKeys.create', { themes, fixture: 'invalid' });

        expect(screen.getByRole('heading', { level: 2, name: 'Create API key' })).not.toBeNull();
        expect(screen.getByText('A description of at least 4 characters must be provided.')).not.toBeNull();
        expect(screen.getByLabelText('Description').getAttribute('aria-invalid')).toBe('true');
        expect(screen.getByRole('button', { name: 'Create API key' })).toHaveProperty('disabled', true);
    });

    test('submits the engine form and forwards edits of both fields', () => {
        const submit = vi.fn();
        const onDescription = vi.fn();
        const onIps = vi.fn();
        const base = apiKeyCreateModel({ submit });
        rendered = renderView('account.apiKeys.create', {
            themes,
            model: {
                ...base,
                fields: {
                    description: field('description', { attributes: { type: 'text' }, onChange: onDescription }),
                    allowedIps: field('allowedIps', { onChange: onIps }),
                },
            },
        });

        fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Nightly backups' } });
        expect(onDescription).toHaveBeenCalled();

        const ips = screen.getByLabelText('Allowed IPs');
        expect(ips.tagName).toBe('TEXTAREA');
        expect(ips.getAttribute('placeholder')).toBe('192.168.1.10\n10.0.0.0/24');
        fireEvent.change(ips, { target: { value: '203.0.113.10\n10.0.0.0/24' } });
        expect(onIps).toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Create API key' }));
        expect(submit).toHaveBeenCalledTimes(1);
    });

    test('shows the created key once in a dialog and dismisses it', () => {
        const dismiss = vi.fn();
        const secret = 'ptlc_9mQ4rT2xVbN8kLw3Zp7Hy1Jc6Fs0Dg5Ae';
        rendered = renderView('account.apiKeys.create', {
            themes,
            model: apiKeyCreateModel({ createdKey: secret, dismissCreatedKey: dismiss }),
        });

        const dialog = screen.getByRole('dialog', { name: 'API key created' });
        expect(within(dialog).getByText('Your API key')).not.toBeNull();
        expect(within(dialog).getByText(secret)).not.toBeNull();
        expect(within(dialog).getByText('For security, this key will not be shown again.')).not.toBeNull();
        expect(within(dialog).getByRole('button', { name: 'Copy API key' })).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
        expect(dismiss).toHaveBeenCalledTimes(1);
    });
});

describe('account.apiKeys.list', () => {
    test('shows the empty state and the zero count', () => {
        rendered = renderView('account.apiKeys.list', { themes, fixture: 'empty' });

        expect(rendered.container.querySelector('[data-plasma-api-count]')?.textContent).toBe('0 active');
        expect(screen.getByText('There are no API keys for this account.')).not.toBeNull();
        expect(rendered.container.querySelector('[data-plasma-api-keys]')).toBeNull();
    });

    test('shows skeleton rows while loading', () => {
        rendered = renderView('account.apiKeys.list', { themes, fixture: 'loading' });

        expect(screen.getByRole('status', { name: 'Loading API keys...' })).not.toBeNull();
        expect(rendered.container.querySelector('[data-plasma-api-count]')).toBeNull();
    });

    test('asks for confirmation and removes the chosen key', async () => {
        const pending = deferred();
        const remove = vi.fn(() => pending.promise);
        rendered = renderView('account.apiKeys.list', { themes, model: apiKeyListModel({ remove }) });

        fireEvent.click(screen.getByRole('button', { name: 'Delete API key Deploy script' }));
        expect(screen.getByText('Delete API key?')).not.toBeNull();
        expect(screen.getByText(/Requests using the Deploy script key will stop working/)).not.toBeNull();
        expect(remove).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Delete key' }));
        expect(remove).toHaveBeenCalledWith('ptlc_7hX2kQ9vLm');
        expect(screen.getByRole('button', { name: 'Delete key' })).not.toBeNull();

        await act(async () => {
            pending.resolve();
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(screen.queryByRole('button', { name: 'Delete key' })).toBeNull();
    });

    test('disables the row delete actions while a removal is in flight', () => {
        rendered = renderView('account.apiKeys.list', { themes, model: apiKeyListModel({ deleting: true }) });

        expect(screen.getByRole('button', { name: 'Delete API key Deploy script' })).toHaveProperty('disabled', true);
    });
});

describe('account.sshKeys.create', () => {
    test('submits the name and public key and shows the pending state', () => {
        const submit = vi.fn();
        const onName = vi.fn();
        const onPublicKey = vi.fn();
        const base = sshKeyCreateModel({ submit });
        rendered = renderView('account.sshKeys.create', {
            themes,
            model: {
                ...base,
                fields: {
                    name: field('name', { attributes: { type: 'text' }, onChange: onName }),
                    publicKey: field('publicKey', { onChange: onPublicKey }),
                },
            },
        });

        expect(screen.getByRole('heading', { level: 2, name: 'Add SSH key' })).not.toBeNull();
        const name = screen.getByLabelText('SSH key name');
        expect(name).toHaveProperty('placeholder', 'e.g. Work MacBook Pro');
        fireEvent.change(name, { target: { value: 'Work laptop' } });
        expect(onName).toHaveBeenCalled();

        const key = screen.getByLabelText('Public key');
        expect(key.tagName).toBe('TEXTAREA');
        expect(screen.getByText('Enter your public SSH key.')).not.toBeNull();
        fireEvent.change(key, { target: { value: 'ssh-ed25519 AAAA test@laptop' } });
        expect(onPublicKey).toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
        expect(submit).toHaveBeenCalledTimes(1);

        rendered = renderView('account.sshKeys.create', { themes, fixture: 'submitting' });
        const save = screen.getByRole('button', { name: 'Save' });
        expect(save).toHaveProperty('disabled', true);
        expect(save.getAttribute('aria-busy')).toBe('true');
    });
});

describe('account.sshKeys.list', () => {
    test('shows the empty state and the zero count', () => {
        rendered = renderView('account.sshKeys.list', { themes, fixture: 'empty' });

        expect(rendered.container.querySelector('[data-plasma-ssh-count]')?.textContent).toBe('0 saved');
        expect(screen.getByText('There are no SSH keys for this account.')).not.toBeNull();
    });

    test('shows skeleton rows while loading', () => {
        rendered = renderView('account.sshKeys.list', { themes, fixture: 'loading' });

        expect(screen.getByRole('status', { name: 'Loading SSH keys...' })).not.toBeNull();
        expect(rendered.container.querySelector('[data-plasma-ssh-count]')).toBeNull();
    });

    test('asks for confirmation and removes the chosen key', async () => {
        const pending = deferred();
        const remove = vi.fn(() => pending.promise);
        rendered = renderView('account.sshKeys.list', { themes, model: sshKeyListModel({ remove }) });

        fireEvent.click(screen.getByRole('button', { name: 'Delete SSH key Laptop' }));
        expect(screen.getByText('Delete SSH key?')).not.toBeNull();
        expect(screen.getByText(/The Laptop key will stop working for SFTP access/)).not.toBeNull();
        expect(remove).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Delete key' }));
        expect(remove).toHaveBeenCalledWith('W1kFq9n8Zt2c6Vb0RkM5yXo3sLe7uPj4hAdGiQ');

        await act(async () => {
            pending.resolve();
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(screen.queryByRole('button', { name: 'Delete key' })).toBeNull();
    });
});

describe('removal questions of the key lists', () => {
    const lists = [
        [
            'API',
            'Deploy script',
            (remove: () => Promise<void>) => {
                rendered = renderView('account.apiKeys.list', { themes, model: apiKeyListModel({ remove }) });
            },
        ],
        [
            'SSH',
            'Laptop',
            (remove: () => Promise<void>) => {
                rendered = renderView('account.sshKeys.list', { themes, model: sshKeyListModel({ remove }) });
            },
        ],
    ] as const;

    test.each(lists)('Cancel keeps the %s key', async (kind, name, show) => {
        const remove = vi.fn(async () => {});
        show(remove);

        fireEvent.click(screen.getByRole('button', { name: `Delete ${kind} key ${name}` }));
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(remove).not.toHaveBeenCalled();
    });

    test('an SSH key is removed once and the question stays until the answer', async () => {
        const pending = deferred();
        const remove = vi.fn(() => pending.promise);
        rendered = renderView('account.sshKeys.list', { themes, model: sshKeyListModel({ remove }) });

        fireEvent.click(screen.getByRole('button', { name: 'Delete SSH key Laptop' }));
        const dialog = screen.getByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete key' }));
        expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveProperty('disabled', true);
        fireEvent.submit(dialog.querySelector('form')!);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(remove).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('dialog')).not.toBeNull();

        await act(async () => pending.resolve());
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('counts a single key in the singular', () => {
        const [apiKey] = apiKeyListModel().keys;
        rendered = renderView('account.apiKeys.list', { themes, model: apiKeyListModel({ keys: [apiKey!] }) });
        expect(rendered.container.querySelector('[data-plasma-api-count]')?.textContent).toBe('1 active');
        rendered.unmount();

        const [sshKey] = sshKeyListModel().keys;
        rendered = renderView('account.sshKeys.list', { themes, model: sshKeyListModel({ keys: [sshKey!] }) });
        expect(rendered.container.querySelector('[data-plasma-ssh-count]')?.textContent).toBe('1 saved');
    });
});

describe('copying a secret', () => {
    const showSecret = () => {
        rendered = renderView('account.twoFactor', { themes, model: twoFactorModel({ dialog: 'enable' }) });

        return screen.getByRole('button', { name: 'Copy secret key' });
    };
    const icon = (button: HTMLElement) => button.querySelector('svg')?.getAttribute('class');

    test('copies the ungrouped secret and confirms it for a moment', async () => {
        vi.useFakeTimers();
        try {
            const copy = showSecret();
            const idle = icon(copy);
            await act(async () => {
                fireEvent.click(copy);
            });
            expect(copyText).toHaveBeenCalledWith('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP');
            expect(toast.success).toHaveBeenCalledWith('Copied to clipboard.');
            expect(icon(copy)).not.toBe(idle);

            await act(() => vi.advanceTimersByTimeAsync(1500));
            expect(icon(copy)).toBe(idle);
        } finally {
            vi.useRealTimers();
        }
    });

    test('asks to copy it by hand when the browser refuses', async () => {
        copyText.mockResolvedValueOnce(false);
        const copy = showSecret();
        const idle = icon(copy);
        await act(async () => {
            fireEvent.click(copy);
        });
        expect(toast.error).toHaveBeenCalledWith('Could not copy. Select the text and copy it by hand.');
        expect(toast.success).not.toHaveBeenCalled();
        expect(icon(copy)).toBe(idle);
    });
});

describe('two-step dialogs while they wait', () => {
    const busyButton = (dialog: HTMLElement, name: string) => within(dialog).getByRole('button', { name });

    test('the QR code can arrive before the secret', () => {
        const base = twoFactorModel({ dialog: 'enable' });
        rendered = renderView('account.twoFactor', {
            themes,
            model: { ...base, setup: { ...base.setup, secret: null } },
        });
        expect(screen.getByRole('img', { name: 'QR code to scan with your authenticator app' })).not.toBeNull();
        expect(screen.getByText('Loading secret...')).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Copy secret key' })).toBeNull();
    });

    test('neither dialog can be left or sent again while it submits', () => {
        const closeDialog = vi.fn();
        const enable = twoFactorModel({ dialog: 'enable', closeDialog });
        rendered = renderView('account.twoFactor', {
            themes,
            model: { ...enable, setup: { ...enable.setup, canSubmit: true, submitting: true } },
        });
        let dialog = screen.getByRole('dialog');
        expect(busyButton(dialog, 'Enable').getAttribute('aria-busy')).toBe('true');
        expect(busyButton(dialog, 'Enable')).toHaveProperty('disabled', true);
        expect(busyButton(dialog, 'Cancel')).toHaveProperty('disabled', true);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        rendered.unmount();

        const disable = twoFactorModel({ enabled: true, dialog: 'disable', closeDialog });
        rendered = renderView('account.twoFactor', {
            themes,
            model: { ...disable, disable: { ...disable.disable, submitting: true } },
        });
        dialog = screen.getByRole('dialog');
        expect(busyButton(dialog, 'Disable').getAttribute('aria-busy')).toBe('true');
        expect(busyButton(dialog, 'Disable')).toHaveProperty('disabled', true);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(closeDialog).not.toHaveBeenCalled();
    });
});

describe('cards while they submit', () => {
    test('the password and API key buttons are busy', () => {
        rendered = renderView('account.password', { themes, model: passwordModel({ submitting: true }) });
        const update = screen.getByRole('button', { name: 'Update password' });
        expect(update).toHaveProperty('disabled', true);
        expect(update.getAttribute('aria-busy')).toBe('true');
        rendered.unmount();

        rendered = renderView('account.apiKeys.create', { themes, model: apiKeyCreateModel({ submitting: true }) });
        const create = document.querySelector('button[type="submit"]')!;
        expect(create).toHaveProperty('disabled', true);
        expect(create.getAttribute('aria-busy')).toBe('true');
    });

    test('the avatar can be neither uploaded nor removed', () => {
        rendered = renderView('account.avatar', { themes, model: avatarModel({ submitting: true }) });
        const upload = screen.getByRole('button', { name: 'Upload avatar' });
        expect(upload).toHaveProperty('disabled', true);
        expect(upload.getAttribute('aria-busy')).toBe('true');
        expect(screen.getByRole('button', { name: 'Remove avatar' })).toHaveProperty('disabled', true);
    });

    test('leaving the file picker without a file clears the selection', () => {
        const select = vi.fn();
        rendered = renderView('account.avatar', { themes, model: avatarModel({ select }) });
        fireEvent.change(screen.getByLabelText('Avatar file'), { target: { files: [] } });
        expect(select).toHaveBeenCalledWith(null);
    });

    test('Cancel keeps the profile photo', async () => {
        const remove = vi.fn();
        rendered = renderView('account.avatar', { themes, model: avatarModel({ remove }) });
        fireEvent.click(screen.getByRole('button', { name: 'Remove avatar' }));
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(remove).not.toHaveBeenCalled();
    });
});
