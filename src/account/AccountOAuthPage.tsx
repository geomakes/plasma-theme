import { useT } from '../i18n';
import { useDocumentTitle } from '../overview/useDocumentTitle';
import { AccountPage } from './AccountPage';
import { OAuthSection } from './OAuthSection';

/**
 * Extension screen `account-oauth` (`/account/oauth`): the Stitch "OAuth connections" account
 * page. `OAuthSection` draws the linked and available providers, the link result notice returned
 * by the OAuth flow (`?oauth_linked=1` / `?oauth_error=<code>`) and the unlink confirmation.
 */
export default function AccountOAuthPage() {
    const { t } = useT('account');
    useDocumentTitle(t('document_title_oauth'));

    return (
        <AccountPage title={t('oauth_title')} description={t('oauth_description')} active='oauth'>
            <OAuthSection />
        </AccountPage>
    );
}
