import { act, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { setProviderConfig } from '../core/configStore';
import { setPlasmaCaptchaToken } from './captchaStore';
import { registerAccount } from './registerApi';
import { authThemes, clearThemeSettings, installFetch, setThemeSettings } from './testSupport';
import { resetTestLocale } from './testI18n';

vi.mock('./registerApi', () => ({ registerAccount: vi.fn() }));

// `renderView` mounts a view without the Panel's ExtensionMount; the dictionary-backed `useT`.
vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const mockedRegister = vi.mocked(registerAccount);

const RECEIVED = 'If these details can be used, your account has been created and you can sign in.';

let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(authThemes), 180_000);

beforeEach(() => {
    mockedRegister.mockReset();
    setProviderConfig({});
    installFetch();
    setThemeSettings({});
    window.history.replaceState(null, '', '/auth/login');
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
    document.head.querySelectorAll('script[data-plasma-captcha]').forEach((script) => script.remove());
    window.history.replaceState(null, '', '/');
});

function buttonByName(name: string): HTMLButtonElement {
    const buttons = [...(rendered?.container.querySelectorAll('button') ?? [])];
    const button = buttons.find((candidate) => candidate.textContent?.trim() === name);
    if (button === undefined) throw new Error(`No button named "${name}".`);

    return button;
}

function change(name: string, value: string): void {
    const input = rendered?.container.querySelector<HTMLInputElement>(`input[name="${name}"]`);
    if (input === null || input === undefined) throw new Error(`No register field named "${name}".`);
    fireEvent.change(input, { target: { value } });
}

function fillValidRegister(): void {
    change('email', 'alex@example.test');
    change('username', 'alex_01');
    change('name_first', 'Alex');
    change('name_last', 'Rivera');
    change('password', 'correct horse');
    change('password_confirmation', 'correct horse');
}

function openRegister(): void {
    act(() => {
        fireEvent.click(buttonByName('Create an account'));
    });
}

function submitForm(): void {
    const form = rendered?.container.querySelector('form');
    if (form === null || form === undefined) throw new Error('No register form.');
    act(() => {
        fireEvent.submit(form);
    });
}

describe('inline registration toggle', () => {
    test('shows the register form from ?register=1 and hides it when registration is disabled', () => {
        window.history.replaceState(null, '', '/auth/login?register=1');
        setProviderConfig({ registration_enabled: true });

        // The register step intentionally has no login form, so the login form slot is absent while it shows.
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default', strict: false });
        expect(rendered.container.querySelector('h1')?.textContent).toBe('Create an account');
        expect(rendered.container.querySelectorAll('input[name]')).toHaveLength(6);
        expect(rendered.container.querySelector('[data-plasma-login-step="register"]')).not.toBeNull();

        rendered.unmount();
        setProviderConfig({ registration_enabled: false });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        expect(rendered.container.querySelector('h1')?.textContent).toBe('Welcome back');
        expect(rendered.container.querySelector('[data-plasma-login-step="login"]')).not.toBeNull();
        expect(buttonByName('Sign in')).toBeTruthy();
    });

    test('Create an account swaps the form, sets ?register=1, and Sign in returns to login', () => {
        setProviderConfig({ registration_enabled: true });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });

        expect(rendered.container.querySelector('h1')?.textContent).toBe('Welcome back');
        expect(buttonByName('Create an account')).toBeTruthy();

        openRegister();
        expect(rendered.container.querySelector('h1')?.textContent).toBe('Create an account');
        expect(new URLSearchParams(window.location.search).get('register')).toBe('1');
        expect(rendered.container.querySelector<HTMLInputElement>('input[name="username"]')).not.toBeNull();
        expect(rendered.container.querySelector('button[type="submit"]')?.textContent).toContain('Create account');

        act(() => {
            fireEvent.click(buttonByName('Sign in'));
        });
        expect(rendered.container.querySelector('h1')?.textContent).toBe('Welcome back');
        expect(new URLSearchParams(window.location.search).get('register')).toBeNull();
        expect(rendered.container.querySelector<HTMLInputElement>('input[name="username"]')).not.toBeNull();
    });

    test('shows no Create an account control when registration is disabled', () => {
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });

        const switchButton = [...rendered.container.querySelectorAll('button')].find(
            (button) => button.textContent?.trim() === 'Create an account'
        );
        expect(switchButton).toBeUndefined();
        expect(rendered.container.textContent).not.toContain('Create an account');
    });
});

describe('register form validation', () => {
    test('reports each missing field on submit and does not call the API', () => {
        setProviderConfig({ registration_enabled: true });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        openRegister();
        submitForm();

        const text = rendered.container.textContent ?? '';
        expect(text).toContain('Enter your email address.');
        expect(text).toContain('Choose a username.');
        expect(text).toContain('Enter your first name.');
        expect(text).toContain('Enter your last name.');
        expect(text).toContain('Choose a password.');
        expect(text).toContain('Repeat your password.');
        for (const name of ['email', 'username', 'name_first', 'name_last', 'password', 'password_confirmation']) {
            expect(
                rendered.container
                    .querySelector<HTMLInputElement>(`input[name="${name}"]`)
                    ?.getAttribute('aria-invalid')
            ).toBe('true');
        }
        expect(mockedRegister).not.toHaveBeenCalled();
    });

    test('validates a field on blur and clears its error once the value is valid', () => {
        setProviderConfig({ registration_enabled: true });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        openRegister();
        const email = rendered.container.querySelector<HTMLInputElement>('input[name="email"]');
        if (email === null) throw new Error('Missing email field.');

        act(() => {
            fireEvent.blur(email);
        });
        expect(rendered.container.textContent).toContain('Enter your email address.');

        change('email', 'alex@example.test');
        expect(rendered.container.textContent).not.toContain('Enter your email address.');
        expect(email.getAttribute('aria-invalid')).toBeNull();
    });

    test('submits the snake_case body and shows the server message on success', async () => {
        mockedRegister.mockResolvedValue(
            'If these details can be used, your account has been created and you can sign in.'
        );
        setProviderConfig({ registration_enabled: true });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        openRegister();
        fillValidRegister();
        submitForm();

        await waitFor(() => {
            expect(rendered?.container.querySelector('h1')?.textContent).toBe('Registration received');
        });
        expect(rendered.container.textContent).toContain(RECEIVED);
        expect(mockedRegister).toHaveBeenCalledTimes(1);
        expect(mockedRegister).toHaveBeenCalledWith(
            {
                email: 'alex@example.test',
                username: 'alex_01',
                name_first: 'Alex',
                name_last: 'Rivera',
                password: 'correct horse',
                password_confirmation: 'correct horse',
            },
            RECEIVED
        );
        expect(rendered.container.querySelector('form')).toBeNull();

        act(() => {
            fireEvent.click(buttonByName('Go to sign in'));
        });
        expect(rendered.container.querySelector('h1')?.textContent).toBe('Welcome back');
        expect(new URLSearchParams(window.location.search).get('register')).toBeNull();
    });

    test('shows server 422 messages at their fields', async () => {
        mockedRegister.mockRejectedValue({
            response: {
                status: 422,
                data: {
                    errors: {
                        email: ['The email has already been taken.'],
                        username: ['The username has already been taken.'],
                    },
                },
            },
        });
        setProviderConfig({ registration_enabled: true });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        openRegister();
        fillValidRegister();
        submitForm();

        await waitFor(() => {
            expect(rendered?.container.textContent).toContain('The email has already been taken.');
        });
        expect(rendered.container.textContent).toContain('The username has already been taken.');
        expect(
            rendered.container.querySelector<HTMLInputElement>('input[name="email"]')?.getAttribute('aria-invalid')
        ).toBe('true');
        expect(rendered.container.querySelector('h1')?.textContent).toBe('Create an account');
    });
});

describe('a registration in progress or refused', () => {
    beforeEach(() => {
        setProviderConfig({ registration_enabled: true });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        openRegister();
        fillValidRegister();
    });

    const alerts = () =>
        [...(rendered?.container.querySelectorAll('[role="alert"]') ?? [])].map((alert) => alert.textContent);

    test('sends a double submit once and blocks the form meanwhile', async () => {
        let finish: (message: string) => void = () => undefined;
        mockedRegister.mockReturnValue(new Promise<string>((resolve) => (finish = resolve)));
        submitForm();
        submitForm();

        expect(mockedRegister).toHaveBeenCalledOnce();
        const submit = rendered?.container.querySelector<HTMLButtonElement>('button[type="submit"]');
        expect(submit?.disabled).toBe(true);
        expect(submit?.getAttribute('aria-busy')).toBe('true');
        expect(buttonByName('Sign in').disabled).toBe(true);

        await act(async () => finish('Done.'));
        expect(rendered?.container.querySelector('h1')?.textContent).toBe('Registration received');
        expect(document.activeElement).toBe(rendered?.container.querySelector('[data-plasma-register-success]'));
    });

    test('normalises what was typed: trims, lower-cases the username and keeps the password as is', async () => {
        mockedRegister.mockResolvedValue('Done.');
        change('email', ' alex@example.test ');
        change('username', ' Alex_01 ');
        change('name_first', ' Alex ');
        change('name_last', ' Rivera ');
        change('password', ' correct horse ');
        change('password_confirmation', ' correct horse ');
        submitForm();

        await waitFor(() => expect(mockedRegister).toHaveBeenCalledOnce());
        expect(mockedRegister.mock.calls[0]?.[0]).toEqual({
            email: 'alex@example.test',
            username: 'alex_01',
            name_first: 'Alex',
            name_last: 'Rivera',
            password: ' correct horse ',
            password_confirmation: ' correct horse ',
        });
        await waitFor(() => expect(rendered?.container.querySelector('form')).toBeNull());
    });

    test('a failure without field messages is shown above the form until something changes', async () => {
        mockedRegister.mockRejectedValue(new Error('The panel is unreachable'));
        submitForm();

        await waitFor(() => expect(alerts()).toEqual(['The panel is unreachable']));
        expect(buttonByName('Create account').disabled).toBe(false);
        change('email', 'other@example.test');
        expect(alerts()).toEqual([]);
    });

    test('changing either password clears the complaint of both', () => {
        change('password', 'short');
        change('password_confirmation', 'other');
        submitForm();
        const invalid = () =>
            [...(rendered?.container.querySelectorAll('[aria-invalid="true"]') ?? [])].map((input) =>
                input.getAttribute('name')
            );
        expect(invalid()).toEqual(['password', 'password_confirmation']);

        change('password', 'long enough');
        expect(invalid()).toEqual([]);
        expect(mockedRegister).not.toHaveBeenCalled();
    });

    test('leaving a valid field reports nothing', () => {
        const email = rendered?.container.querySelector<HTMLInputElement>('input[name="email"]');
        act(() => {
            fireEvent.blur(email!);
        });

        expect(email?.getAttribute('aria-invalid')).toBeNull();
        expect(rendered?.container.textContent).not.toContain('Enter your email address.');
    });
});

describe('register captcha', () => {
    test('blocks submit without a token, sends the token, and shows a captcha error from the server', async () => {
        setProviderConfig({
            registration_enabled: true,
            captcha_provider: 'hcaptcha',
            captcha_site_key: 'hcaptcha-site-key',
        });
        mockedRegister.mockRejectedValue({
            response: {
                status: 422,
                data: { errors: { plasma_captcha: ['The captcha check failed. Please try again.'] } },
            },
        });
        rendered = renderView('page.auth.login', { themes: authThemes, fixture: 'default' });
        openRegister();
        fillValidRegister();

        expect(rendered.container.querySelector('.plasma-auth-captcha')?.getAttribute('data-plasma-captcha')).toBe(
            'hcaptcha'
        );
        submitForm();
        expect(rendered.container.textContent).toContain('Complete the verification challenge above.');
        expect(mockedRegister).not.toHaveBeenCalled();

        act(() => {
            setPlasmaCaptchaToken('captcha-token');
        });
        submitForm();

        await waitFor(() => {
            expect(rendered?.container.textContent).toContain('The captcha check failed. Please try again.');
        });
        expect(mockedRegister).toHaveBeenCalledTimes(1);
        expect(mockedRegister).toHaveBeenCalledWith(
            expect.objectContaining({ plasma_captcha: 'captcha-token', email: 'alex@example.test' }),
            RECEIVED
        );
        const hidden = rendered.container.querySelector<HTMLInputElement>('input[name="plasma_captcha"]');
        expect(hidden?.value).toBe('');
    });
});
