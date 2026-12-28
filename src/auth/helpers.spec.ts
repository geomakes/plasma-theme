import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { oauthProvidersSchema, oauthStartPath } from './oauth';
import { EMPTY_REGISTER_VALUES, isValidEmail, validateRegister, validateRegisterField } from './registerRules';
import { withCaptchaToken } from './captchaInterceptor';
import { loginDictionary, translate } from './testI18n';

const en = (key: string, values?: Record<string, string | number>): string => translate('en', key, values);

describe('OAuth provider response', () => {
    test('keeps the name and key used by the links and drops presentation extras', () => {
        const parsed = oauthProvidersSchema.parse({
            data: [{ id: 1, name: 'Discord', provider_key: 'discord', button_colour: '#5865F2', icon: 'discord' }],
        });

        expect(parsed.data).toEqual([{ name: 'Discord', provider_key: 'discord' }]);
        expect(oauthStartPath(parsed.data[0] ?? { name: '', provider_key: 'discord' })).toBe('/plasma/oauth/discord');
    });

    test('rejects a key that cannot be the route parameter', () => {
        expect(() => oauthProvidersSchema.parse({ data: [{ name: 'Bad', provider_key: '../admin' }] })).toThrow();
        expect(() => oauthProvidersSchema.parse({ data: [{ name: 'Bad', provider_key: 'Discord' }] })).toThrow();
    });
});

describe('registration rules', () => {
    const valid = {
        email: 'alex@example.test',
        username: 'alex_01',
        name_first: 'Alex',
        name_last: 'Rivera',
        password: 'correct horse',
        password_confirmation: 'correct horse',
    };

    test('accepts a complete valid form and reports nothing', () => {
        expect(validateRegister(valid, en)).toEqual({});
    });

    test('reports every missing field', () => {
        const errors = validateRegister(EMPTY_REGISTER_VALUES, en);

        expect(Object.keys(errors).sort()).toEqual([
            'email',
            'name_first',
            'name_last',
            'password',
            'password_confirmation',
            'username',
        ]);
        expect(errors.email).toBe('Enter your email address.');
        expect(errors.password).toBe('Choose a password.');
    });

    test('validates the email shape after trimming', () => {
        expect(validateRegisterField('email', { ...valid, email: '  alex@example.test ' }, en)).toBeNull();
        expect(validateRegisterField('email', { ...valid, email: 'alex' }, en)).toBe('Enter a valid email address.');
    });

    test('mirrors the Panel Username rule: 3 characters, starts and ends alphanumeric', () => {
        expect(validateRegisterField('username', { ...valid, username: 'ab' }, en)).toContain('3 to 191');
        expect(validateRegisterField('username', { ...valid, username: '-alex' }, en)).toContain('starting and ending');
        expect(validateRegisterField('username', { ...valid, username: 'alex.' }, en)).toContain('starting and ending');
        expect(validateRegisterField('username', { ...valid, username: 'Alex.01' }, en)).toBeNull();
        expect(validateRegisterField('username', { ...valid, username: 'alex_01-ok' }, en)).toBeNull();
    });

    test('requires 8 characters and a matching confirmation', () => {
        expect(validateRegisterField('password', { ...valid, password: 'short' }, en)).toBe(
            'Use at least 8 characters.'
        );
        expect(validateRegisterField('password', { ...valid, password: '12345678' }, en)).toBeNull();
        expect(
            validateRegisterField('password_confirmation', { ...valid, password_confirmation: 'correct hors' }, en)
        ).toBe('The passwords do not match.');
        expect(validateRegisterField('password_confirmation', { ...valid, password_confirmation: '' }, en)).toBe(
            'Repeat your password.'
        );
    });

    test('reports the translated messages in Spanish', () => {
        const es = (key: string, values?: Record<string, string | number>): string => translate('es', key, values);

        expect(validateRegisterField('email', { ...valid, email: '' }, es)).toBe('Escribe tu correo electrónico.');
        expect(validateRegisterField('password', { ...valid, password: 'short' }, es)).toBe(
            'Usa al menos 8 caracteres.'
        );
    });
});

describe('login translations', () => {
    const enDictionary = loginDictionary('en');
    const esDictionary = loginDictionary('es');

    test('en and es carry the same flat keys with non-empty values', () => {
        expect(Object.keys(enDictionary).sort()).toEqual(Object.keys(esDictionary).sort());
        expect(Object.keys(enDictionary).length).toBeGreaterThan(50);
        expect(Object.values(enDictionary).every((value) => value.trim() !== '')).toBe(true);
        expect(Object.values(esDictionary).every((value) => value.trim() !== '')).toBe(true);
    });

    test('both locales use the same :placeholder names', () => {
        const placeholders = (value: string): string[] => (value.match(/:[a-z0-9_]+/g) ?? []).sort();

        for (const [key, value] of Object.entries(enDictionary)) {
            expect(placeholders(esDictionary[key] ?? ''), key).toEqual(placeholders(value));
        }
    });

    test('every t() key in the auth area exists in both dictionaries', () => {
        const files = readdirSync('src/auth').filter(
            (file) =>
                /\.(ts|tsx)$/.test(file) &&
                !file.endsWith('.spec.ts') &&
                !file.endsWith('.spec.tsx') &&
                file !== 'testI18n.ts'
        );

        for (const file of files) {
            const source = readFileSync(join('src/auth', file), 'utf8');
            for (const match of source.matchAll(/\bt\('([a-z0-9_]+)'/g)) {
                const key = match[1];
                if (key === undefined) continue;
                expect(enDictionary[key], `${file}: ${key}`).toBeDefined();
                expect(esDictionary[key], `${file}: ${key}`).toBeDefined();
            }
        }
    });
});

describe('withCaptchaToken', () => {
    test('adds plasma_captcha to a JSON body without mutating the input', () => {
        const body = { user: 'alex', password: 'secret' };
        const next = withCaptchaToken(body, 'token-1');

        expect(next).toEqual({ user: 'alex', password: 'secret', plasma_captcha: 'token-1' });
        expect(body).toEqual({ user: 'alex', password: 'secret' });
    });

    test('leaves the body untouched without a token or without an object body', () => {
        const body = { user: 'alex' };

        expect(withCaptchaToken(body, '')).toBe(body);
        expect(withCaptchaToken('raw', 'token-1')).toBe('raw');
        expect(withCaptchaToken(null, 'token-1')).toBeNull();
    });
});

describe('auth.css contract', () => {
    const css = readFileSync('src/auth/auth.css', 'utf8');

    test('lets the marquee login page take over the auth layout frame', () => {
        expect(css).toContain(':has([data-plasma-login])');
        expect(css).toContain('.plasma-auth-layout-chrome');
        expect(css).toContain('.plasma-auth-layout-main');
        expect(css).toContain('.plasma-auth-layout-body');
    });

    test('keeps the submit spinner and respects reduced motion', () => {
        expect(css).toContain('@keyframes plasma-auth-spin');
        expect(css).toContain('.plasma-auth-spinner');
        expect(css).toContain('prefers-reduced-motion: reduce');
    });

    test('no longer carries the removed gallery panel styles', () => {
        expect(css).not.toContain('plasma-auth-gallery');
        expect(css).not.toContain('plasma-auth-panel');
        expect(css).not.toContain('login_panel_bg');
    });
});

describe('isValidEmail (registration rule)', () => {
    test.each(['alex@example.test', 'a@b.co', 'first.last+tag@sub.example.com', 'ALEX@EXAMPLE.TEST', 'a@b.c.d'])(
        'accepts %s',
        (email) => {
            expect(isValidEmail(email)).toBe(true);
        }
    );

    test.each([
        '',
        'alex',
        'alex@',
        '@example.test',
        'alex@example',
        'alex@.example',
        'alex@example.',
        'alex@ex..ample.com',
        'a@@b.c',
        'a b@c.d',
        ' a@b.c',
    ])('refuses %j', (email) => {
        expect(isValidEmail(email)).toBe(false);
    });

    test('is linear on adversarial input (no catastrophic backtracking)', () => {
        const started = performance.now();
        expect(isValidEmail(`${'a'.repeat(50_000)}@${'b'.repeat(50_000)}`)).toBe(false);
        expect(isValidEmail(`${'a'.repeat(100_000)}`)).toBe(false);
        expect(isValidEmail(`a@${'b'.repeat(20_000)}..c`)).toBe(false);

        // A backtracking regex takes seconds on these inputs; the string-based check is O(n).
        expect(performance.now() - started).toBeLessThan(100);
    });
});

describe('registration field boundaries (lengths, trimming, numeric minimums)', () => {
    const valid = {
        email: 'alex@example.test',
        username: 'alex_01',
        name_first: 'Alex',
        name_last: 'Rivera',
        password: 'correct horse',
        password_confirmation: 'correct horse',
    };
    const fit = (length: number, char = 'a'): string => char.repeat(length);

    test('enforces 191 characters on every field, at the boundary', () => {
        expect(validateRegisterField('email', { ...valid, email: `${fit(178)}@example.test` }, en)).toBeNull();
        expect(validateRegisterField('email', { ...valid, email: `${fit(179)}@example.test` }, en)).toContain('191');
        expect(validateRegisterField('name_first', { ...valid, name_first: fit(191) }, en)).toBeNull();
        expect(validateRegisterField('name_first', { ...valid, name_first: fit(192) }, en)).toContain('191');
        expect(validateRegisterField('name_last', { ...valid, name_last: fit(191) }, en)).toBeNull();
        expect(validateRegisterField('name_last', { ...valid, name_last: fit(192) }, en)).toContain('191');
        expect(
            validateRegisterField('password', { ...valid, password: fit(191), password_confirmation: fit(191) }, en)
        ).toBeNull();
        expect(
            validateRegisterField('password', { ...valid, password: fit(192), password_confirmation: fit(192) }, en)
        ).toContain('191');
        expect(validateRegisterField('username', { ...valid, username: `a${fit(189)}b` }, en)).toBeNull();
        expect(validateRegisterField('username', { ...valid, username: `a${fit(190)}b` }, en)).toContain('3 to 191');
    });

    test('trims username, first and last name before validating', () => {
        expect(validateRegisterField('username', { ...valid, username: '  alex_01  ' }, en)).toBeNull();
        expect(validateRegisterField('name_first', { ...valid, name_first: '  Alex  ' }, en)).toBeNull();
        expect(validateRegisterField('name_last', { ...valid, name_last: '  Rivera  ' }, en)).toBeNull();
        // Whitespace-only values are empty once trimmed.
        expect(validateRegisterField('name_first', { ...valid, name_first: '   ' }, en)).toBe('Enter your first name.');
        expect(validateRegisterField('name_last', { ...valid, name_last: '   ' }, en)).toBe('Enter your last name.');
    });

    test('accepts a three-character username (minimum)', () => {
        expect(validateRegisterField('username', { ...valid, username: 'abc' }, en)).toBeNull();
        expect(validateRegisterField('username', { ...valid, username: 'ab' }, en)).toContain('3 to 191');
    });

    test('rejects username and password shorter than their minimums', () => {
        expect(validateRegisterField('username', { ...valid, username: 'ab' }, en)).toContain('3 to 191');
        expect(validateRegisterField('password', { ...valid, password: '1234567' }, en)).toBe(
            'Use at least 8 characters.'
        );
        expect(
            validateRegisterField('password', { ...valid, password: '12345678', password_confirmation: '12345678' }, en)
        ).toBeNull();
    });
});
