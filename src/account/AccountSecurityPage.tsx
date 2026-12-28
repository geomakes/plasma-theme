import { View } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { useDocumentTitle } from '../overview/useDocumentTitle';
import { AccountPage } from './AccountPage';
import { PrivacyCard } from './PrivacyCard';

/**
 * Extension screen `account-security` (`/account/security`): the Stitch "Security" account page.
 * The password form, two-step verification and privacy mode are the engine subviews
 * (`account.password`, `account.twoFactor`) and the theme's own privacy card, so validation,
 * requests, toasts and 2FA setup stay the Panel's.
 */
export default function AccountSecurityPage() {
    const { t } = useT('account');
    useDocumentTitle(t('document_title_security'));

    return (
        <AccountPage title={t('security_title')} description={t('security_description')} active='security'>
            <div className='grid grid-cols-1 items-start gap-lg lg:grid-cols-12' data-plasma-account-security=''>
                <div className='lg:col-span-7'>
                    <View name='account.password' />
                </div>
                <div className='flex flex-col gap-lg lg:col-span-5'>
                    <View name='account.twoFactor' />
                    <PrivacyCard />
                </div>
            </div>
        </AccountPage>
    );
}
