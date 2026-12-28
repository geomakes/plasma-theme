import type { ViewProps } from '@pterodactyl/sdk';
import { useT } from '../i18n';
import { AccountCard } from './AccountCard';
import { AccountField, AccountPasswordField } from './AccountField';
import { AccountSpinner } from './Feedback';
import { primaryButtonClass } from './styles';

/**
 * `account.password`: the Stitch "Change password" card (Security account page): current
 * password, then the new password and its confirmation side by side, and the submit that hands
 * the engine form's values to the update endpoint.
 */
export default function PasswordCard({ model, className }: ViewProps<'account.password'>) {
    const { t } = useT('account');

    return (
        <AccountCard
            icon='lock'
            title={t('password_title')}
            description={t('password_description')}
            className={className}
        >
            <form
                noValidate
                className='flex flex-col gap-lg'
                data-plasma-password-form=''
                onSubmit={(event) => {
                    event.preventDefault();
                    model.submit();
                }}
            >
                <AccountField
                    field={model.fields.current}
                    label={t('password_current')}
                    placeholder={t('password_placeholder')}
                />
                <div className='grid grid-cols-1 gap-md md:grid-cols-2'>
                    <AccountPasswordField
                        field={model.fields.password}
                        label={t('password_new')}
                        placeholder={t('password_placeholder')}
                        onGenerate={model.fields.confirmPassword.setValue}
                    />
                    <AccountField
                        field={model.fields.confirmPassword}
                        label={t('password_confirm')}
                        placeholder={t('password_placeholder')}
                    />
                </div>
                <div className='flex justify-end'>
                    <button
                        type='submit'
                        className={primaryButtonClass}
                        disabled={!model.canSubmit || model.submitting}
                        aria-busy={model.submitting || undefined}
                    >
                        {model.submitting && <AccountSpinner />}
                        <span>{t('password_submit')}</span>
                    </button>
                </div>
            </form>
        </AccountCard>
    );
}
