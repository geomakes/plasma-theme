import { useEffect, useRef, useState } from 'react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import type { AuthOptions } from '../core/config';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { AuthField } from './AuthField';
import { AuthHeading } from './AuthHeading';
import { CaptchaWidget } from './CaptchaWidget';
import { resetPlasmaCaptcha } from './captchaStore';
import { OAuthButtons } from './OAuthButtons';
import { authInlineLinkClass, authPrimaryButtonClass } from './styles';
import { cn } from '../ui/cn';
import { PanelLink, Slot } from '../core/panelHost';

export interface LoginFormProps {
    readonly model: ViewProps<'page.auth.login'>['model'];
    /** The Plasma captcha widget and whether self-registration is on (public provider config). */
    readonly auth: AuthOptions;
    /** Toggles to the inline register form; null when registration is disabled. */
    readonly onRegister: (() => void) | null;
    /** Move keyboard focus to the username field when the form replaces the register form. */
    readonly autoFocus?: boolean;
}

/**
 * The Stitch login form: username, password (with its reveal button and the forgot link), captcha
 * widgets, the primary action, the `auth.login.form.after` slot and the optional OAuth providers.
 * Every engine field is drawn from its `fieldProps` and submitted through `model.submit`; the
 * panel's captcha component is rendered whenever the engine sets it.
 */
export function LoginForm({ model, auth, onRegister, autoFocus = false }: LoginFormProps) {
    const { t } = useT('login');
    const PanelCaptcha = model.Captcha;
    const wasSubmitting = useRef(false);
    const [revealPassword, setRevealPassword] = useState(false);

    // A token was spent on the failed request; give the next attempt a fresh challenge.
    useEffect(() => {
        if (wasSubmitting.current && !model.submitting) resetPlasmaCaptcha();
        wasSubmitting.current = model.submitting;
    }, [model.submitting]);

    return (
        <>
            <AuthHeading title={t('title')} description={t('subtitle')} />
            <form
                className='flex flex-col gap-lg'
                noValidate
                data-plasma-login-form=''
                onSubmit={(event) => {
                    event.preventDefault();
                    model.submit();
                }}
            >
                <AuthField
                    field={model.fields.username}
                    label={t('username')}
                    placeholder={t('username_placeholder')}
                    autoFocus={autoFocus}
                />
                <AuthField
                    field={model.fields.password}
                    label={t('password')}
                    placeholder={t('password_placeholder')}
                    type={revealPassword ? 'text' : 'password'}
                    inputClassName='pr-10'
                    labelAction={
                        <PanelLink destination={model.forgotPassword} className={authInlineLinkClass}>
                            {t('forgot')}
                        </PanelLink>
                    }
                    trailing={
                        <button
                            type='button'
                            aria-label={revealPassword ? t('hide_password') : t('show_password')}
                            onClick={() => setRevealPassword((visible) => !visible)}
                            className='absolute right-sm top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-11 h-11 lg:w-8 lg:h-8 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary'
                        >
                            <Icon name={revealPassword ? 'visibility_off' : 'visibility'} className='text-title-md' />
                        </button>
                    }
                />
                {auth.captcha !== null && <CaptchaWidget captcha={auth.captcha} />}
                {PanelCaptcha !== null && <PanelCaptcha />}
                <button
                    type='submit'
                    className={authPrimaryButtonClass}
                    disabled={!model.canSubmit || model.submitting}
                    aria-busy={model.submitting || undefined}
                >
                    {model.submitting && <span aria-hidden='true' className='plasma-auth-spinner' />}
                    <span>{t('sign_in')}</span>
                </button>
                <Slot name='auth.login.form.after' data={model.route} />
                <OAuthButtons />
            </form>
            {onRegister !== null && (
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('new_here')}{' '}
                    <button
                        type='button'
                        className={cn(authInlineLinkClass, 'font-label text-label-md')}
                        disabled={model.submitting}
                        onClick={onRegister}
                    >
                        {t('create_account')}
                    </button>
                </p>
            )}
        </>
    );
}
