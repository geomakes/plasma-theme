import { PanelLink } from '@pterodactyl/sdk';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { AuthField } from './AuthField';
import { AuthHeading } from './AuthHeading';
import { authInlineLinkClass, authPrimaryButtonClass } from './styles';
import { cn } from '../ui/cn';

/** `page.auth.password`: asks for the account email and lets the engine send the reset link. */
export default function ForgotPasswordPage({ model, className }: ViewProps<'page.auth.password'>) {
    const { t } = useT('login');
    const PanelCaptcha = model.Captcha;

    return (
        <div className={cn('flex w-full flex-col gap-xl', className)} data-plasma-auth-page='password'>
            <AuthHeading title={t('forgot_title')} description={t('forgot_description')} />
            <form
                className='flex flex-col gap-lg'
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    model.submit();
                }}
            >
                <AuthField
                    field={model.fields.email}
                    label={t('email_address')}
                    description={t('email_description')}
                    autoFocus
                />
                {PanelCaptcha !== null && <PanelCaptcha />}
                <button
                    type='submit'
                    className={authPrimaryButtonClass}
                    disabled={!model.canSubmit || model.submitting}
                    aria-busy={model.submitting || undefined}
                >
                    {model.submitting && <span aria-hidden='true' className='plasma-auth-spinner' />}
                    <span>{t('send_reset_link')}</span>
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
