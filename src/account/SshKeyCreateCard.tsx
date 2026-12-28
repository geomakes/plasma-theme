import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { AccountCard } from './AccountCard';
import { AccountField, AccountTextArea } from './AccountField';
import { AccountSpinner } from './Feedback';
import { primaryButtonClass } from './styles';

/**
 * `account.sshKeys.create`: the Stitch "Add SSH key" card. The engine form owns the name and the
 * public key (including validation); the card submits `model.submit` and shows the pending state.
 */
export default function SshKeyCreateCard({ model, className }: ViewProps<'account.sshKeys.create'>) {
    const { t } = useT('account');

    return (
        <AccountCard icon='terminal' title={t('ssh_create_title')} className={className}>
            <form
                noValidate
                className='flex flex-col gap-lg'
                data-plasma-ssh-key-form=''
                onSubmit={(event) => {
                    event.preventDefault();
                    model.submit();
                }}
            >
                <AccountField
                    field={model.fields.name}
                    label={t('ssh_name_label')}
                    placeholder={t('ssh_name_placeholder')}
                />
                <AccountTextArea
                    field={model.fields.publicKey}
                    label={t('ssh_public_key_label')}
                    placeholder={t('ssh_public_key_placeholder')}
                    description={t('ssh_public_key_help')}
                    rows={4}
                />
                <div className='flex justify-end'>
                    <button
                        type='submit'
                        className={primaryButtonClass}
                        disabled={!model.canSubmit || model.submitting}
                        aria-busy={model.submitting || undefined}
                    >
                        {model.submitting ? <AccountSpinner /> : <Icon name='save' className='text-title-md' />}
                        <span>{t('ssh_create_submit')}</span>
                    </button>
                </div>
            </form>
        </AccountCard>
    );
}
