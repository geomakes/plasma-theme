import { Dialog, type ViewProps } from '@pterodactyl/sdk';
import { Icon } from '../icons';
import { useT } from '../i18n';
import { AccountCard } from './AccountCard';
import { AccountField, AccountTextArea } from './AccountField';
import { AccountSpinner, CopyTextButton } from './Feedback';
import { primaryButtonClass } from './styles';

interface CreatedKeyDialogProps {
    readonly apiKey: string | null;
    readonly onClose: () => void;
}

/** Shown once with the new key (identifier + secret); the secret is never returned by the list. */
function CreatedKeyDialog({ apiKey, onClose }: CreatedKeyDialogProps) {
    const { t } = useT('account');

    return (
        <Dialog
            open={apiKey !== null}
            onClose={onClose}
            preventExternalClose
            title={t('api_created_title')}
            description={t('api_created_description')}
        >
            <div className='flex flex-col gap-sm pt-md'>
                <p className='font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                    {t('api_created_label')}
                </p>
                <div className='flex items-start gap-sm rounded-sm border border-light-outline bg-light-surface p-md dark:border-dark-outline dark:bg-dark-surface'>
                    <code className='min-w-0 flex-1 break-all font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface'>
                        {apiKey ?? ''}
                    </code>
                    <CopyTextButton text={apiKey ?? ''} label={t('api_created_copy')} />
                </div>
                <p className='flex items-start gap-xs font-body text-body-sm text-light-warning dark:text-dark-warning'>
                    <Icon name='warning' className='mt-0.5 shrink-0 text-title-md' />
                    <span>{t('api_created_warning')}</span>
                </p>
            </div>
            <Dialog.Footer>
                <button type='button' className={primaryButtonClass} onClick={onClose}>
                    {t('api_created_done')}
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}

/**
 * `account.apiKeys.create`: the Stitch "Create API key" card. The engine form owns both fields
 * (description and the one-IP-per-line allowed IPs) and the create request; the card draws the
 * form and the show-once dialog with the new key from `model.createdKey`.
 */
export default function ApiKeyCreateCard({ model, className }: ViewProps<'account.apiKeys.create'>) {
    const { t } = useT('account');

    return (
        <AccountCard icon='vpn_key' title={t('api_create_title')} className={className}>
            <form
                noValidate
                className='flex flex-col gap-lg'
                data-plasma-api-key-form=''
                onSubmit={(event) => {
                    event.preventDefault();
                    model.submit();
                }}
            >
                <AccountField
                    field={model.fields.description}
                    label={t('api_description_label')}
                    placeholder={t('api_description_placeholder')}
                    description={t('api_description_help')}
                />
                <AccountTextArea
                    field={model.fields.allowedIps}
                    label={t('api_ips_label')}
                    placeholder={t('api_ips_placeholder')}
                    description={t('api_ips_help')}
                    rows={4}
                />
                <div className='flex justify-end'>
                    <button
                        type='submit'
                        className={primaryButtonClass}
                        disabled={!model.canSubmit || model.submitting}
                        aria-busy={model.submitting || undefined}
                    >
                        {model.submitting ? <AccountSpinner /> : <Icon name='add' className='text-title-md' />}
                        <span>{t('api_create_submit')}</span>
                    </button>
                </div>
            </form>
            <CreatedKeyDialog apiKey={model.createdKey} onClose={model.dismissCreatedKey} />
        </AccountCard>
    );
}
