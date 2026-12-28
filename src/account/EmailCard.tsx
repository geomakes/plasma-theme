import type { ViewProps } from '@pterodactyl/sdk';
import { useT } from '../i18n';
import { AccountCard } from './AccountCard';
import { AccountField } from './AccountField';
import { AccountSpinner } from './Feedback';
import { primaryButtonClass } from './styles';

/**
 * `account.email`: the Stitch "Email address" card. The engine form owns the email and current
 * password fields, their validation and the update request; the card submits `model.submit`.
 */
export default function EmailCard({ model, className }: ViewProps<'account.email'>) {
    const { t } = useT('account');

    return (
        <AccountCard icon='mail' title={t('email_title')} description={t('email_description')} className={className}>
            <form
                noValidate
                className='flex flex-col gap-lg'
                data-plasma-email-form=''
                onSubmit={(event) => {
                    event.preventDefault();
                    model.submit();
                }}
            >
                <div className='grid grid-cols-1 gap-md md:grid-cols-2'>
                    <AccountField field={model.fields.email} label={t('email_label')} />
                    <AccountField
                        field={model.fields.password}
                        label={t('email_password_label')}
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
                        <span>{t('email_submit')}</span>
                    </button>
                </div>
            </form>
        </AccountCard>
    );
}
