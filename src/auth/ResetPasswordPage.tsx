import { PanelLink, type FieldModel } from '@pterodactyl/sdk';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { AuthField } from './AuthField';
import { AuthHeading } from './AuthHeading';
import { authInlineLinkClass, authPrimaryButtonClass } from './styles';
import { cn } from '../ui/cn';

const noop = (): void => {};

/** The account being reset comes from the emailed link; it is shown read-only, not as an input. */
function emailField(email: string): FieldModel {
    return {
        fieldProps: {
            name: 'email',
            type: 'email',
            value: email,
            disabled: true,
            onChange: noop,
            onBlur: noop,
        },
        setValue: noop,
        error: null,
    };
}

/** `page.auth.passwordReset`: the new password and its confirmation, submitted by the engine. */
export default function ResetPasswordPage({ model, className }: ViewProps<'page.auth.passwordReset'>) {
    const { t } = useT('login');
    const PanelCaptcha = model.Captcha;

    return (
        <div className={cn('flex w-full flex-col gap-xl', className)} data-plasma-auth-page='passwordReset'>
            <AuthHeading title={t('reset_title')} description={t('reset_description')} />
            <form
                className='flex flex-col gap-lg'
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    model.submit();
                }}
            >
                <AuthField field={emailField(model.email)} label={t('email')} />
                <AuthField
                    field={model.fields.password}
                    label={t('new_password')}
                    description={t('new_password_description')}
                    autoFocus
                />
                <AuthField field={model.fields.passwordConfirmation} label={t('confirm_new_password')} />
                {PanelCaptcha !== null && <PanelCaptcha />}
                <button
                    type='submit'
                    className={authPrimaryButtonClass}
                    disabled={!model.canSubmit || model.submitting}
                    aria-busy={model.submitting || undefined}
                >
                    {model.submitting && <span aria-hidden='true' className='plasma-auth-spinner' />}
                    <span>{t('reset_password')}</span>
                </button>
                <div className='flex justify-center'>
                    <PanelLink destination={model.login} className={authInlineLinkClass}>
                        {t('back_to_sign_in')}
                    </PanelLink>
                </div>
            </form>
        </div>
    );
}
