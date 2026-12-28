import { PanelLink } from '@pterodactyl/sdk';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { AuthField } from './AuthField';
import { AuthHeading } from './AuthHeading';
import { authInlineLinkClass, authPrimaryButtonClass, authTextButtonClass } from './styles';
import { cn } from '../ui/cn';

/**
 * `page.auth.checkpoint`: the second step of a two-factor sign-in. The engine swaps the `code`
 * field between an authenticator code and a recovery code; the toggle asks it to do so.
 */
export default function CheckpointPage({ model, className }: ViewProps<'page.auth.checkpoint'>) {
    const { t } = useT('login');

    return (
        <div className={cn('flex w-full flex-col gap-xl', className)} data-plasma-auth-page='checkpoint'>
            <AuthHeading
                title={model.recovery ? t('checkpoint_recovery_title') : t('checkpoint_title')}
                description={model.recovery ? t('checkpoint_recovery_description') : t('checkpoint_description')}
            />
            <form
                className='flex flex-col gap-lg'
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    model.submit();
                }}
            >
                <AuthField
                    field={model.fields.code}
                    label={model.recovery ? t('checkpoint_recovery_label') : t('checkpoint_label')}
                    mono
                    autoFocus
                />
                <button
                    type='submit'
                    className={authPrimaryButtonClass}
                    disabled={!model.canSubmit || model.submitting}
                    aria-busy={model.submitting || undefined}
                >
                    {model.submitting && <span aria-hidden='true' className='plasma-auth-spinner' />}
                    <span>{t('verify')}</span>
                </button>
                <div className='flex justify-center'>
                    <button type='button' className={authTextButtonClass} onClick={model.toggleRecovery}>
                        {model.recovery ? t('checkpoint_use_authenticator') : t('checkpoint_use_recovery')}
                    </button>
                </div>
                <div className='flex justify-center'>
                    <PanelLink destination={model.login} className={authInlineLinkClass}>
                        {t('back_to_sign_in')}
                    </PanelLink>
                </div>
            </form>
        </div>
    );
}
