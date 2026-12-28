import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { useDocumentTitle } from '../overview/useDocumentTitle';
import { AccountAlert } from './AccountAlert';
import { AccountPage } from './AccountPage';
import { CardSkeleton, RetryButton } from './Feedback';

/**
 * `page.account.ssh`: the Stitch "SSH Keys" screen. The engine page model says whether the keys
 * loaded, failed (with a retry) or are still loading; once ready, the left card is
 * `account.sshKeys.create` and the right card is `account.sshKeys.list`. The engine renders the
 * `account.ssh.before` / `account.ssh.after` slots around this page.
 */
export default function SshKeysPage({ model, className }: ViewProps<'page.account.ssh'>) {
    const { t } = useT('account');
    useDocumentTitle(t('document_title_ssh'));

    return (
        <AccountPage title={t('ssh_title')} description={t('ssh_description')} active='ssh' className={className}>
            {model.loading ? (
                <div
                    className='grid grid-cols-1 items-start gap-lg lg:grid-cols-12'
                    role='status'
                    aria-busy='true'
                    aria-label={t('ssh_page_loading')}
                    data-plasma-ssh-loading=''
                >
                    <CardSkeleton className='lg:col-span-6' />
                    <CardSkeleton className='lg:col-span-6' />
                </div>
            ) : model.error !== null ? (
                <AccountAlert
                    tone='danger'
                    role='alert'
                    title={t('failed_title')}
                    action={<RetryButton onRetry={model.retry} />}
                >
                    {model.error}
                </AccountAlert>
            ) : (
                <div className='grid grid-cols-1 items-start gap-lg lg:grid-cols-12'>
                    <div className='lg:col-span-6'>
                        <View name='account.sshKeys.create' />
                    </div>
                    <div className='lg:col-span-6'>
                        <View name='account.sshKeys.list' />
                    </div>
                </div>
            )}
        </AccountPage>
    );
}
