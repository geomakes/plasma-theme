import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import type { FieldAttributes, FieldModel } from '@pterodactyl/sdk';
import type { AuthOptions } from '../core/config';
import { describeApiError, validationErrors } from '../core/api/request';
import { useT } from '../i18n';
import { AuthField } from './AuthField';
import { AuthHeading } from './AuthHeading';
import { CaptchaWidget } from './CaptchaWidget';
import { getPlasmaCaptchaToken, resetPlasmaCaptcha, subscribePlasmaCaptchaToken } from './captchaStore';
import { OAuthButtons } from './OAuthButtons';
import { registerAccount, type RegisterPayload } from './registerApi';
import {
    EMPTY_REGISTER_VALUES,
    REGISTER_FIELD_NAMES,
    validateRegister,
    validateRegisterField,
    type RegisterErrors,
    type RegisterFieldName,
    type RegisterValues,
} from './registerRules';
import { authInlineLinkClass, authPrimaryButtonClass } from './styles';
import { cn } from '../ui/cn';

export interface RegisterFormProps {
    /** The Plasma captcha widget, when the provider and site key are set. */
    readonly auth: AuthOptions;
    /** Leaves registration and shows the login form again. */
    readonly onBack: () => void;
}

function serverErrors(fields: Readonly<Record<string, string>>): RegisterErrors {
    const errors: RegisterErrors = {};

    for (const name of REGISTER_FIELD_NAMES) {
        const message = fields[name];
        if (message !== undefined) errors[name] = message;
    }

    return errors;
}

/**
 * Inline self-registration, toggled inside the login page when `registration_enabled` is on
 * (POST /plasma/register). Fields validate on blur and on submit; the server's 422 messages replace
 * the local ones at their field. The success view shows the backend's neutral message and links back
 * to sign in. Styled with the same Stitch inputs and primary button as the login form.
 */
export function RegisterForm({ auth, onBack }: RegisterFormProps) {
    const { t } = useT('login');
    const [values, setValues] = useState<RegisterValues>(EMPTY_REGISTER_VALUES);
    const [errors, setErrors] = useState<RegisterErrors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [captchaError, setCaptchaError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [success, setSuccess] = useState<string | null>(null);
    const successRef = useRef<HTMLDivElement>(null);
    const captchaToken = useSyncExternalStore(
        subscribePlasmaCaptchaToken,
        getPlasmaCaptchaToken,
        getPlasmaCaptchaToken
    );

    useEffect(() => {
        if (success !== null) successRef.current?.focus();
    }, [success]);

    const change = (name: RegisterFieldName, value: string): void => {
        setValues((current) => ({ ...current, [name]: value }));
        setFormError(null);
        setCaptchaError(null);
        setErrors((current) => {
            const next = { ...current };
            delete next[name];
            if (name === 'password' || name === 'password_confirmation') {
                delete next.password;
                delete next.password_confirmation;
            }

            return next;
        });
    };

    const blur = (name: RegisterFieldName): void => {
        const error = validateRegisterField(name, values, t);
        setErrors((current) => {
            const next = { ...current };
            if (error === null) delete next[name];
            else next[name] = error;

            return next;
        });
    };

    const field = (
        name: RegisterFieldName,
        attributes: Pick<FieldAttributes, 'type' | 'autoComplete'>
    ): FieldModel => ({
        fieldProps: {
            name,
            ...attributes,
            value: values[name],
            disabled: submitting,
            onChange: (event) => change(name, event.target.value),
            onBlur: () => blur(name),
        },
        setValue: (value) => change(name, value),
        error: errors[name] ?? null,
    });

    const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
        event.preventDefault();
        if (submitting) return;

        setFormError(null);
        setCaptchaError(null);
        const nextErrors = validateRegister(values, t);
        setErrors(nextErrors);
        const captchaMissing = auth.captcha !== null && captchaToken === '';
        if (captchaMissing) setCaptchaError(t('captcha_required'));
        if (Object.keys(nextErrors).length > 0 || captchaMissing) return;

        const payload: RegisterPayload = {
            email: values.email.trim(),
            username: values.username.trim().toLowerCase(),
            name_first: values.name_first.trim(),
            name_last: values.name_last.trim(),
            password: values.password,
            password_confirmation: values.password_confirmation,
            ...(captchaToken === '' ? {} : { plasma_captcha: captchaToken }),
        };

        setSubmitting(true);
        try {
            setSuccess(await registerAccount(payload, t('register_received_body')));
        } catch (cause) {
            const fields = validationErrors(cause);
            setErrors(serverErrors(fields));
            if (fields.plasma_captcha !== undefined) setCaptchaError(fields.plasma_captcha);
            if (Object.keys(fields).length === 0) setFormError(describeApiError(cause));
            // The request reached the server (which checks the captcha first), so a retry needs a new token.
            resetPlasmaCaptcha();
        } finally {
            setSubmitting(false);
        }
    };

    if (success !== null) {
        return (
            <div
                className='flex flex-col gap-xl'
                role='status'
                tabIndex={-1}
                ref={successRef}
                data-plasma-register-success=''
            >
                <AuthHeading title={t('register_received')} description={success} />
                <button type='button' className={authPrimaryButtonClass} onClick={onBack}>
                    {t('go_to_sign_in')}
                </button>
            </div>
        );
    }

    return (
        <>
            <AuthHeading title={t('register_title')} description={t('register_subtitle')} />
            <form className='flex flex-col gap-lg' noValidate onSubmit={submit} data-plasma-register-form=''>
                {formError !== null && (
                    <p className='font-body text-body-sm text-light-error dark:text-dark-error' role='alert'>
                        {formError}
                    </p>
                )}
                <AuthField
                    field={field('email', { type: 'email', autoComplete: 'email' })}
                    label={t('email_address')}
                    autoFocus
                />
                <AuthField
                    field={field('username', { type: 'text', autoComplete: 'username' })}
                    label={t('register_username')}
                    description={t('register_username_help')}
                />
                <AuthField
                    field={field('name_first', { type: 'text', autoComplete: 'given-name' })}
                    label={t('first_name')}
                />
                <AuthField
                    field={field('name_last', { type: 'text', autoComplete: 'family-name' })}
                    label={t('last_name')}
                />
                <AuthField
                    field={field('password', { type: 'password', autoComplete: 'new-password' })}
                    label={t('password')}
                    description={t('password_help')}
                />
                <AuthField
                    field={field('password_confirmation', { type: 'password', autoComplete: 'new-password' })}
                    label={t('confirm_password')}
                />
                {auth.captcha !== null && (
                    <div className='flex flex-col gap-sm'>
                        <CaptchaWidget captcha={auth.captcha} />
                        {captchaError !== null && (
                            <p className='font-body text-body-sm text-light-error dark:text-dark-error' role='alert'>
                                {captchaError}
                            </p>
                        )}
                    </div>
                )}
                <button
                    type='submit'
                    className={authPrimaryButtonClass}
                    disabled={submitting}
                    aria-busy={submitting || undefined}
                >
                    {submitting && <span aria-hidden='true' className='plasma-auth-spinner' />}
                    <span>{t('register_submit')}</span>
                </button>
                <OAuthButtons />
            </form>
            <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {t('already_account')}{' '}
                <button
                    type='button'
                    className={cn(authInlineLinkClass, 'font-label text-label-md')}
                    disabled={submitting}
                    onClick={onBack}
                >
                    {t('sign_in')}
                </button>
            </p>
        </>
    );
}
