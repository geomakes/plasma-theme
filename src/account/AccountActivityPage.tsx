import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { useDocumentTitle } from '../overview/useDocumentTitle';
import { AccountPage } from './AccountPage';

/**
 * `page.account.activity`: the Stitch "User Activity" screen chrome (title, description and the
 * account sub-navigation). The timeline itself is the shared `activity.log` block from
 * `src/activity` rendered for `scope='account'`; the engine renders the `account.activity.before`
 * / `account.activity.after` slots around this page.
 */
export default function AccountActivityPage({ className }: ViewProps<'page.account.activity'>) {
    const { t } = useT('account');
    useDocumentTitle(t('document_title_activity'));

    return (
        <AccountPage
            title={t('activity_title')}
            description={t('activity_description')}
            active='activity'
            className={className}
        >
            <View name='activity.log' scope='account' />
        </AccountPage>
    );
}
