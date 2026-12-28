import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { useDocumentTitle } from '../overview/useDocumentTitle';
import { AccountAlert } from './AccountAlert';
import { AccountPage } from './AccountPage';
import { AppearanceCard } from './AppearanceCard';
import { smallQuietButtonClass } from './styles';
import { cn } from '../ui/cn';
import { Slot, View } from '../core/panelHost';
import { AccountScreenLink } from './AccountScreenLink';

/**
 * `page.account.overview`: the Stitch "Profile settings" account overview (photo, email and
 * appearance). The Security and OAuth Stitch screens are their own extension screens at
 * `/account/security` and `/account/oauth`; the sub-navigation links to them.
 *
 * The cards come from the engine subviews (`account.avatar`, `account.email`), so validation,
 * requests and toasts stay the Panel's; this page only places them and keeps the two overview
 * slots.
 */
export default function AccountOverviewPage({ model, className }: ViewProps<'page.account.overview'>) {
    const { t } = useT('account');
    useDocumentTitle(t('document_title_overview'));

    return (
        <AccountPage
            title={t('profile_title')}
            description={t('profile_description')}
            active='profile'
            className={className}
        >
            {model.twoFactorRequired && (
                <AccountAlert
                    tone='danger'
                    role='alert'
                    title={t('two_factor_required_title')}
                    icon='phonelink_lock'
                    action={
                        <AccountScreenLink screen='security' className={cn(smallQuietButtonClass, 'h-9 px-md')}>
                            <Icon name='shield' className='text-title-md' />
                            <span>{t('two_factor_required_action')}</span>
                        </AccountScreenLink>
                    }
                >
                    {t('two_factor_required_description')}
                </AccountAlert>
            )}

            <Slot name='account.overview.before' />

            <section
                id='profile'
                aria-label={t('profile_section')}
                className='grid grid-cols-1 items-start gap-lg lg:grid-cols-12'
                data-plasma-account-profile=''
            >
                <div className='flex flex-col gap-lg lg:col-span-7'>
                    {model.userAvatarsEnabled && <View name='account.avatar' />}
                    <View name='account.email' />
                </div>
                <div className='flex flex-col gap-lg lg:col-span-5'>
                    <AppearanceCard />
                </div>
            </section>

            <Slot name='account.overview.after' />
        </AccountPage>
    );
}
