import { useState } from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { preloadTheme, renderView, renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import type { FieldModel } from '@pterodactyl/sdk/theme';
import { setProviderConfig } from '../core/configStore';
import * as locale from '../core/locale';
import { AuthLanguageSelect } from './AuthLanguageSelect';
import { getPlasmaCaptchaToken, setPlasmaCaptchaToken } from './captchaStore';
import { LoginForm } from './LoginForm';
import { authThemes, clearThemeSettings, installFetch, loginModel, plainField, setThemeSettings } from './testSupport';
import { resetTestLocale, setTestLocale } from './testI18n';

// `renderView` mounts a view without the Panel's ExtensionMount; the dictionary-backed `useT`.
vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

let rendered: RenderedView | undefined;

const fieldWith = (name: string, value: string, onChange = vi.fn(), onBlur = vi.fn()): FieldModel => ({
    fieldProps: { name, type: 'text', value, onChange, onBlur },
    setValue: vi.fn(),
    error: null,
});

beforeAll(() => preloadTheme(authThemes), 180_000);

beforeEach(() => {
    setProviderConfig({});
    installFetch();
    setThemeSettings({});
    resetTestLocale();
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    setProviderConfig({});
    setPlasmaCaptchaToken('');
    clearThemeSettings();
    resetTestLocale();
    vi.unstubAllGlobals();
});

describe('layout.auth', () => {
    test('draws a top-left wordmark, the theme toggle, the page in <main>, and a small footer', () => {
        rendered = renderView('layout.auth', {
            themes: authThemes,
            fixture: 'default',
            input: { children: <p data-testid='child'>Page content</p> },
        });
        const { container } = rendered;
        const header = container.querySelector('header');
        const main = container.querySelector('main#main');

        expect(container.querySelector('[data-plasma-auth-layout]')).not.toBeNull();
        expect(header?.querySelector('[data-plasma-wordmark]')?.textContent).toContain('Pterodactyl');
        expect(header?.querySelector('.plasma-icon')).not.toBeNull();
        expect(header?.querySelector('button[aria-label="Toggle color scheme"]')).not.toBeNull();
        expect(main?.contains(container.querySelector('[data-testid="child"]'))).toBe(true);
        expect(container.querySelector('footer')?.textContent).toContain('Powered by Pterodactyl');
        expect(header && main && header.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    test('shows the panel logo when the brand has one', () => {
        rendered = renderView('layout.auth', { themes: authThemes, fixture: 'logo' });

        const logo = rendered.container.querySelector<HTMLImageElement>('img.plasma-auth-wordmark-logo');

        expect(logo?.getAttribute('src')).toBe('/favicons/android-chrome-192x192.png');
        expect(logo?.getAttribute('alt')).toBe('Pterodactyl');
        expect(rendered.container.querySelector('[data-plasma-wordmark="mark"]')).toBeNull();
    });

    test('takes the panel name from site_name and the footer text from copyright_text', () => {
        setProviderConfig({ site_name: 'Acme Hosting', copyright_text: 'Copyright 2026 Acme Hosting' });

        rendered = renderView('layout.auth', { themes: authThemes, fixture: 'default' });
        const { container } = rendered;

        expect(container.querySelector('[data-plasma-wordmark]')?.textContent).toBe('Acme Hosting');
        expect(container.querySelector('footer')?.textContent).toBe('Copyright 2026 Acme Hosting');
    });

    test('keeps the wordmark on the panel name when site_name is empty, and falls back to Plasma', () => {
        rendered = renderView('layout.auth', { themes: authThemes, fixture: 'default' });

        expect(rendered.container.querySelector('[data-plasma-wordmark]')?.textContent).toContain('Pterodactyl');

        rendered.unmount();
        rendered = renderView('layout.auth', {
            themes: authThemes,
            model: { brand: { name: '  ', logoUrl: null } },
        });
        expect(rendered.container.querySelector('[data-plasma-wordmark]')?.textContent).toContain('Plasma');
    });
});

describe('page.auth.login fixtures', () => {
    test('shows the engine field errors in place and disables submit', () => {
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'invalid' });
        const { container } = rendered;
        const username = container.querySelector<HTMLInputElement>('input[name="username"]');
        const password = container.querySelector<HTMLInputElement>('input[name="password"]');

        expect(container.textContent).toContain('A username or email must be provided.');
        expect(container.textContent).toContain('Please enter your account password.');
        expect(username?.getAttribute('aria-invalid')).toBe('true');
        expect(password?.getAttribute('aria-invalid')).toBe('true');

        const hintId = username?.getAttribute('aria-describedby');
        expect(hintId).toBeTruthy();
        expect(container.querySelector(`#${hintId ?? ''}`)?.textContent).toBe('A username or email must be provided.');
        expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    });

    test('uses the submitting fixture for the button spinner and disabled fields', () => {
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'submitting' });
        const { container } = rendered;
        const button = container.querySelector<HTMLButtonElement>('button[type="submit"]');

        expect(button?.getAttribute('aria-busy')).toBe('true');
        expect(button?.disabled).toBe(true);
        expect(button?.textContent).toContain('Sign in');
        expect(button?.querySelector('.plasma-auth-spinner')).not.toBeNull();
        expect(container.querySelector<HTMLInputElement>('input[name="username"]')?.disabled).toBe(true);
        expect(container.querySelector<HTMLInputElement>('input[name="password"]')?.disabled).toBe(true);
    });

    test('submits through the engine model and keeps the login form slot', () => {
        const submit = vi.fn();

        rendered = renderView('page.auth.login', {
            themes: authThemes,
            model: loginModel({ submit }),
            slots: {
                'auth.login.form.after': ({ data }) => <p data-testid='slot'>Signing in at {data.pathname}</p>,
            },
        });
        const { container } = rendered;
        const form = container.querySelector('form');

        expect(container.querySelector('[data-testid="slot"]')?.textContent).toBe('Signing in at /auth/login');
        expect(form).not.toBeNull();
        act(() => {
            fireEvent.submit(form ?? container);
        });
        expect(submit).toHaveBeenCalledTimes(1);

        const forgot = [...container.querySelectorAll<HTMLAnchorElement>('a')].find(
            (link) => link.textContent === 'Forgot password?'
        );
        expect(forgot?.getAttribute('href')).toBe('/auth/password');
    });

    test('wires every field prop as delivered, including change and blur handlers', () => {
        const onChangeUsername = vi.fn();
        const onChangePassword = vi.fn();
        const onBlurPassword = vi.fn();
        const submit = vi.fn();

        rendered = renderView('page.auth.login', {
            themes: authThemes,
            model: loginModel({
                submit,
                fields: {
                    username: {
                        ...fieldWith('username', 'alex', onChangeUsername),
                        fieldProps: {
                            name: 'username',
                            type: 'text',
                            autoComplete: 'username',
                            value: 'alex',
                            onChange: onChangeUsername,
                            onBlur: vi.fn(),
                        },
                    },
                    password: {
                        ...fieldWith('password', 'secret', onChangePassword, onBlurPassword),
                        fieldProps: {
                            name: 'password',
                            type: 'password',
                            autoComplete: 'current-password',
                            value: 'secret',
                            onChange: onChangePassword,
                            onBlur: onBlurPassword,
                        },
                    },
                },
            }),
        });
        const { container } = rendered;
        const username = container.querySelector<HTMLInputElement>('input[name="username"]');
        const password = container.querySelector<HTMLInputElement>('input[name="password"]');

        expect(username?.value).toBe('alex');
        expect(password?.value).toBe('secret');
        expect(username?.getAttribute('autocomplete')).toBe('username');
        expect(password?.getAttribute('autocomplete')).toBe('current-password');

        if (username === null || password === null) throw new Error('Login fields missing.');
        act(() => {
            fireEvent.change(username, { target: { value: 'bob' } });
            fireEvent.blur(password);
        });
        expect(onChangeUsername).toHaveBeenCalledTimes(1);
        expect(onBlurPassword).toHaveBeenCalledTimes(1);
    });

    test('has no Passkey button; the header offers the Stitch language selector', () => {
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const { container } = rendered;

        expect(container.textContent).not.toContain('Passkey');
        expect(container.querySelector('select[aria-label="Select language"]')).not.toBeNull();
        expect(container.querySelector('header')?.textContent).toContain('English');
    });
});

describe('page.auth.password', () => {
    test('renders the email field through fieldProps and links back to login', () => {
        rendered = renderView('page.auth.password', { themes: authThemes, fixture: 'default' });
        const { container } = rendered;
        const email = container.querySelector<HTMLInputElement>('input');

        expect(container.querySelector('h1')?.textContent).toBe('Reset your password');
        expect(container.querySelector('label')?.textContent).toBe('Email address');
        expect(email?.name).toBe('email');
        expect(email?.type).toBe('email');
        expect(email?.getAttribute('autocomplete')).toBe('email');
        expect(email?.disabled).toBe(false);
        expect(container.querySelector('button[type="submit"]')?.textContent).toContain('Send reset link');

        const back = [...container.querySelectorAll<HTMLAnchorElement>('a')].find(
            (link) => link.textContent === 'Back to sign in'
        );
        expect(back?.getAttribute('href')).toBe('/auth/login');
    });

    test('shows the invalid fixture error with aria wiring', () => {
        rendered = renderView('page.auth.password', { themes: authThemes, fixture: 'invalid' });
        const { container } = rendered;
        const email = container.querySelector<HTMLInputElement>('input[name="email"]');

        expect(email?.getAttribute('aria-invalid')).toBe('true');
        expect(container.querySelector(`#${email?.getAttribute('aria-describedby') ?? ''}`)?.textContent).toBe(
            'A valid email address must be provided to continue.'
        );
        expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    });
});

describe('page.auth.checkpoint', () => {
    const toggle = (container: HTMLElement): HTMLButtonElement | undefined =>
        [...container.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
            button.textContent?.startsWith('Use a')
        );

    test('asks for the authenticator code and offers the recovery toggle', () => {
        rendered = renderView('page.auth.checkpoint', { themes: authThemes, fixture: 'code' });
        const { container } = rendered;
        const code = container.querySelector<HTMLInputElement>('input[name="code"]');

        expect(container.querySelector('h1')?.textContent).toBe('Two-step verification');
        expect(container.querySelector('label')?.textContent).toBe('Authenticator code');
        expect(code?.type).toBe('text');
        expect(code?.getAttribute('autocomplete')).toBe('one-time-code');
        expect(container.querySelector('button[type="submit"]')?.textContent).toContain('Verify');
        expect(toggle(container)?.textContent).toBe('Use a recovery code');
        const back = [...container.querySelectorAll<HTMLAnchorElement>('a')].find(
            (link) => link.textContent === 'Back to sign in'
        );
        expect(back?.getAttribute('href')).toBe('/auth/login');
    });

    test('the recovery fixture switches the label, title and toggle', () => {
        rendered = renderView('page.auth.checkpoint', { themes: authThemes, fixture: 'recovery' });
        const { container } = rendered;

        expect(container.querySelector('h1')?.textContent).toBe('Use a recovery code');
        expect(container.querySelector('label')?.textContent).toBe('Recovery code');
        expect(toggle(container)?.textContent).toBe('Use an authenticator code');
    });

    test('calls model.toggleRecovery from the text button', () => {
        const toggleRecovery = vi.fn();

        rendered = renderView('page.auth.checkpoint', {
            themes: authThemes,
            model: {
                fields: { code: plainField('code', { type: 'text', autoComplete: 'one-time-code' }) },
                submit: () => {},
                canSubmit: true,
                submitting: false,
                recovery: false,
                toggleRecovery,
                login: { to: '/auth/login' },
            },
        });
        const { container } = rendered;
        act(() => {
            fireEvent.click(toggle(container) ?? container);
        });

        expect(toggleRecovery).toHaveBeenCalledTimes(1);
    });
});

describe('page.auth.passwordReset', () => {
    test('renders the old email read-only and both password fields through fieldProps', () => {
        rendered = renderView('page.auth.passwordReset', { themes: authThemes, fixture: 'default' });
        const { container } = rendered;
        const email = container.querySelector<HTMLInputElement>('input[name="email"]');
        const password = container.querySelector<HTMLInputElement>('input[name="password"]');
        const confirmation = container.querySelector<HTMLInputElement>('input[name="passwordConfirmation"]');
        const labels = [...container.querySelectorAll('label')].map((label) => label.textContent);

        expect(container.querySelector('h1')?.textContent).toBe('Choose a new password');
        expect(labels).toEqual(['Email', 'New password', 'Confirm new password']);
        expect(email?.value).toBe('alex@example.test');
        expect(email?.disabled).toBe(true);
        expect(password?.type).toBe('password');
        expect(password?.getAttribute('autocomplete')).toBe('new-password');
        expect(confirmation?.type).toBe('password');
        expect(confirmation?.getAttribute('autocomplete')).toBe('new-password');
        expect(container.querySelector('button[type="submit"]')?.textContent).toContain('Reset password');
        const back = [...container.querySelectorAll<HTMLAnchorElement>('a')].find(
            (link) => link.textContent === 'Back to sign in'
        );
        expect(back?.getAttribute('href')).toBe('/auth/login');
    });

    test('shows the mismatch error and disables submit', () => {
        rendered = renderView('page.auth.passwordReset', { themes: authThemes, fixture: 'mismatch' });
        const { container } = rendered;
        const confirmation = container.querySelector<HTMLInputElement>('input[name="passwordConfirmation"]');

        expect(confirmation?.getAttribute('aria-invalid')).toBe('true');
        expect(container.textContent).toContain('Your new password does not match.');
        expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    });
});

describe('the one-step auth forms', () => {
    const Captcha = () => <div data-testid='panel-captcha' />;
    const shared = { canSubmit: true, submitting: false, login: { to: '/auth/login' } } as const;
    const checkpoint = { ...shared, fields: { code: plainField('code') }, recovery: false, toggleRecovery: () => {} };
    const forgot = { ...shared, fields: { email: plainField('email') }, Captcha };
    const reset = {
        ...shared,
        fields: { password: plainField('password'), passwordConfirmation: plainField('passwordConfirmation') },
        email: 'alex@example.test',
        Captcha,
    };
    type FormState = { readonly submit: () => void; readonly submitting?: boolean; readonly canSubmit?: boolean };

    const forms: readonly (readonly [string, (state: FormState) => RenderedView])[] = [
        [
            'page.auth.checkpoint',
            (state) => renderView('page.auth.checkpoint', { themes: authThemes, model: { ...checkpoint, ...state } }),
        ],
        [
            'page.auth.password',
            (state) => renderView('page.auth.password', { themes: authThemes, model: { ...forgot, ...state } }),
        ],
        [
            'page.auth.passwordReset',
            (state) => renderView('page.auth.passwordReset', { themes: authThemes, model: { ...reset, ...state } }),
        ],
    ];

    test.each(forms)('%s submits through the engine without leaving the page', (_name, mount) => {
        const submit = vi.fn();
        rendered = mount({ submit });
        const form = rendered.container.querySelector('form')!;

        // False: the browser's own submission was prevented.
        expect(fireEvent.submit(form)).toBe(false);
        expect(submit).toHaveBeenCalledOnce();
        expect(rendered.container.querySelector('button[type="submit"]')?.hasAttribute('aria-busy')).toBe(false);
    });

    test.each(forms)('%s blocks its button while the request runs or the form is incomplete', (_name, mount) => {
        rendered = mount({ submit: vi.fn(), submitting: true });
        const busy = rendered.container.querySelector<HTMLButtonElement>('button[type="submit"]');
        expect(busy?.disabled).toBe(true);
        expect(busy?.getAttribute('aria-busy')).toBe('true');
        expect(busy?.querySelector('.plasma-auth-spinner')).not.toBeNull();
        rendered.unmount();

        rendered = mount({ submit: vi.fn(), canSubmit: false });
        const incomplete = rendered.container.querySelector<HTMLButtonElement>('button[type="submit"]');
        expect(incomplete?.disabled).toBe(true);
        expect(incomplete?.hasAttribute('aria-busy')).toBe(false);
    });

    test.each(forms.slice(1))("%s draws the panel's captcha when the engine asks for it", (_name, mount) => {
        rendered = mount({ submit: vi.fn() });

        expect(rendered.container.querySelectorAll('[data-testid="panel-captcha"]')).toHaveLength(1);
    });
});

describe('the login captcha token', () => {
    function LoginHarness({ submitting }: { readonly submitting: boolean }) {
        return (
            <LoginForm
                model={loginModel({ submitting })}
                auth={{ registrationEnabled: false, captcha: null }}
                onRegister={null}
            />
        );
    }

    test('is dropped once an attempt ends, because it can be used only once', () => {
        function Attempts() {
            const [submitting, setSubmitting] = useState(false);

            return (
                <>
                    <button type='button' onClick={() => setSubmitting((current) => !current)}>
                        Next step
                    </button>
                    <LoginHarness submitting={submitting} />
                </>
            );
        }
        rendered = renderWithTheme(<Attempts />, { themes: authThemes });
        const step = screen.getByRole('button', { name: 'Next step' });
        act(() => setPlasmaCaptchaToken('token'));

        fireEvent.click(step);
        expect(getPlasmaCaptchaToken()).toBe('token');
        fireEvent.click(step);
        expect(getPlasmaCaptchaToken()).toBe('');
    });
});

describe('the language selector of the auth pages', () => {
    test('stores the chosen language and applies it to the page', () => {
        const store = vi.spyOn(locale, 'storeLocale').mockImplementation(() => undefined);
        rendered = renderWithTheme(<AuthLanguageSelect />);
        fireEvent.change(screen.getByRole('combobox', { name: 'Select language' }), { target: { value: 'es' } });

        expect(store).toHaveBeenCalledExactlyOnceWith('es');
        store.mockRestore();
    });
});

describe('translated screens', () => {
    test('the login page reads the Spanish dictionary when the panel language is es', () => {
        setTestLocale('es');
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        const { container } = rendered;

        expect(container.querySelector('h1')?.textContent).toBe('Bienvenido de nuevo');
        expect(container.querySelector('label')?.textContent).toBe('Usuario o correo electrónico');
        expect(container.querySelector('button[type="submit"]')?.textContent).toContain('Iniciar sesión');
        expect(container.textContent).toContain('Con tecnología de Pterodactyl');
    });
});
