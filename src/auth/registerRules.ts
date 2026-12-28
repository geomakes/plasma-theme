import type { Translate } from '../i18n';

/*
 * Client-side rules for the inline registration form. They mirror what POST /plasma/register
 * validates (RegisterController: email, username with the Panel's Username regex, names 1..191,
 * password min 8 via Password::min(8) and confirmation) so a mistake is shown at its field before
 * the request. The server remains the authority: its 422 messages replace these.
 *
 * Messages are `login` translation keys; `t` is passed in so this module stays a pure function.
 */

export const REGISTER_FIELD_NAMES = [
    'email',
    'username',
    'name_first',
    'name_last',
    'password',
    'password_confirmation',
] as const;

export type RegisterFieldName = (typeof REGISTER_FIELD_NAMES)[number];
export type RegisterValues = Readonly<Record<RegisterFieldName, string>>;
export type RegisterErrors = Partial<Record<RegisterFieldName, string>>;

export const EMPTY_REGISTER_VALUES: RegisterValues = {
    email: '',
    username: '',
    name_first: '',
    name_last: '',
    password: '',
    password_confirmation: '',
};

/** Local part: no whitespace or "@"; domain: dotted, no empty labels. String-based on purpose:
 * a backtracking regex on user input is a client-side DoS. */
export function isValidEmail(value: string): boolean {
    if (value === '' || /\s/.test(value)) return false;
    const at = value.indexOf('@');
    if (at <= 0 || at !== value.lastIndexOf('@')) return false;
    const domain = value.slice(at + 1);

    return domain.includes('.') && !domain.startsWith('.') && !domain.endsWith('.') && !domain.includes('..');
}
/** The Panel's Username rule (`^[a-z0-9]([\w\.-]+)[a-z0-9]$`), on a case-insensitive value. */
const USERNAME = /^[a-z0-9][a-z0-9._-]*[a-z0-9]$/i;
const LONGEST = 191;
const SHORTEST_PASSWORD = 8;

/** The error for one field, or null when its value is acceptable on its own. */
export function validateRegisterField(name: RegisterFieldName, values: RegisterValues, t: Translate): string | null {
    switch (name) {
        case 'email': {
            const value = values.email.trim();
            if (value === '') return t('register_email_required');
            if (value.length > LONGEST) return t('register_too_long', { max: LONGEST });
            return isValidEmail(value) ? null : t('register_email_invalid');
        }
        case 'username': {
            const value = values.username.trim();
            if (value === '') return t('register_username_required');
            if (value.length < 3 || value.length > LONGEST) return t('register_username_rule');
            return USERNAME.test(value) ? null : t('register_username_rule');
        }
        case 'name_first': {
            const value = values.name_first.trim();
            if (value === '') return t('register_first_name_required');
            return value.length > LONGEST ? t('register_too_long', { max: LONGEST }) : null;
        }
        case 'name_last': {
            const value = values.name_last.trim();
            if (value === '') return t('register_last_name_required');
            return value.length > LONGEST ? t('register_too_long', { max: LONGEST }) : null;
        }
        case 'password':
            if (values.password === '') return t('register_password_required');
            if (values.password.length < SHORTEST_PASSWORD) {
                return t('register_password_short', { min: SHORTEST_PASSWORD });
            }
            return values.password.length > LONGEST ? t('register_too_long', { max: LONGEST }) : null;
        case 'password_confirmation':
            if (values.password_confirmation === '') return t('register_password_confirmation_required');
            return values.password_confirmation === values.password ? null : t('register_password_mismatch');
    }
}

export function validateRegister(values: RegisterValues, t: Translate): RegisterErrors {
    const errors: RegisterErrors = {};

    for (const name of REGISTER_FIELD_NAMES) {
        const error = validateRegisterField(name, values, t);
        if (error !== null) errors[name] = error;
    }

    return errors;
}
