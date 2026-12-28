import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { useDocumentTitle } from '../overview/useDocumentTitle';
import { AccountAlert } from './AccountAlert';
import { AccountPage } from './AccountPage';
import { CardSkeleton, RetryButton } from './Feedback';

/**
 * `page.account.api`: the Stitch "API Keys" screen. The engine page model says whether the keys
 * loaded, failed (with a retry) or are still loading; once ready, the left card is
 * `account.apiKeys.create` and the right card is `account.apiKeys.list`. The engine renders the
 * `account.api.before` / `account.api.after` slots around this page.
 */
export default function ApiKeysPage({ model, className }: ViewProps<'page.account.api'>) {
    const { t } = useT('account');
    useDocumentTitle(t('document_title_api'));

    return (
        <AccountPage title={t('api_title')} description={t('api_description')} active='api' className={className}>
            {model.loading ? (
                <div
                    className='grid grid-cols-1 items-start gap-lg lg:grid-cols-12'
                    role='status'
                    aria-busy='true'
                    aria-label={t('api_page_loading')}
                    data-plasma-api-loading=''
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
                        <View name='account.apiKeys.create' />
                    </div>
                    <div className='lg:col-span-6'>
                        <View name='account.apiKeys.list' />
                    </div>
                </div>
            )}
        </AccountPage>
    );
}
