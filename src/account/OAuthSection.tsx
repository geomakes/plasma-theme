import { useEffect, useState } from 'react';
import { toast } from '@pterodactyl/sdk';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Skeleton } from '../ui/Skeleton';
import { formatDateTime } from './format';
import { AccountAlert } from './AccountAlert';
import { AccountCard } from './AccountCard';
import { EmptyBox, RetryButton } from './Feedback';
import {
    availableProviders,
    clearOAuthReturn,
    oauthLinkPath,
    readOAuthReturn,
    useOAuthIdentities,
    useUnlinkOAuthIdentity,
    type OAuthIdentities,
    type OAuthIdentity,
    type OAuthProvider,
    type OAuthReturn,
} from './oauthApi';
import { cardClass, rowClass, smallDangerButtonClass, smallPrimaryLinkClass } from './styles';
import { cn } from '../ui/cn';

/** The `account` key for a fixed failure code the OAuth flow puts in `?oauth_error=<code>`. */
const OAUTH_ERROR_KEYS: Readonly<Record<string, string>> = {
    denied: 'oauth_error_denied',
    expired: 'oauth_error_expired',
    unavailable: 'oauth_error_unavailable',
    no_account: 'oauth_error_no_account',
    already_linked: 'oauth_error_already_linked',
    failed: 'oauth_error_failed',
    two_factor: 'oauth_error_two_factor',
};

/** The translation key of a returned `oauth_error` code; unknown codes read as a failed link. */
export function oauthErrorMessageKey(code: string): string {
    return OAUTH_ERROR_KEYS[code] ?? 'oauth_error_failed';
}

function initials(name: string): string {
    const letters = name
        .trim()
        .split(/\s+/)
        .filter((part) => part !== '')
        .slice(0, 2)
        .map((part) => Array.from(part)[0] ?? '')
        .join('');

    return letters === '' ? '?' : letters.toUpperCase();
}

function ProviderAvatar({ name, image }: { readonly name: string; readonly image: string | null }) {
    if (image !== null && image !== '') {
        return (
            <img
                src={image}
                alt=''
                referrerPolicy='no-referrer'
                className='h-9 w-9 shrink-0 rounded-full border border-light-outline object-cover dark:border-dark-outline'
            />
        );
    }

    return (
        <span
            aria-hidden='true'
            className='flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-light-primary/30 bg-light-primary/15 font-label text-label-md text-light-primary dark:border-dark-primary/30 dark:bg-dark-primary/15 dark:text-dark-primary'
        >
            {initials(name)}
        </span>
    );
}

function OAuthCardSkeleton() {
    return (
        <div className={cardClass} aria-hidden='true'>
            <div className='flex items-center gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
                <Skeleton className='h-9 w-9 rounded' />
                <Skeleton className='h-5 w-40' />
            </div>
            <Skeleton className='h-24 w-full rounded-sm' />
        </div>
    );
}

interface LinkedCardProps {
    readonly identities: readonly OAuthIdentity[];
    readonly locale: string;
    readonly onUnlink: (identity: OAuthIdentity) => void;
}

function LinkedProvidersCard({ identities, locale, onUnlink }: LinkedCardProps) {
    const { t } = useT('account');

    return (
        <AccountCard icon='link' title={t('oauth_linked_title')}>
            {identities.length === 0 ? (
                <EmptyBox icon='link_off'>{t('oauth_linked_empty')}</EmptyBox>
            ) : (
                <ul role='list' className='flex flex-col gap-sm' data-plasma-oauth-linked=''>
                    {identities.map((identity) => {
                        const name = identity.provider?.name ?? t('oauth_unknown_provider');
                        const secondary = identity.provider_email ?? identity.provider_name ?? null;
                        const linkedAt =
                            identity.created_at === null ? null : formatDateTime(identity.created_at, locale);
                        const details = [
                            secondary,
                            linkedAt === null ? null : t('oauth_linked_date', { date: linkedAt }),
                        ]
                            .filter((part): part is string => part !== null && part !== '')
                            .join(' · ');

                        return (
                            <li
                                key={identity.id}
                                className={cn(rowClass, 'flex-row flex-wrap items-center justify-between gap-md')}
                                data-plasma-oauth-identity={identity.id}
                            >
                                <div className='flex min-w-0 items-center gap-md'>
                                    <ProviderAvatar name={name} image={identity.provider_avatar} />
                                    <div className='flex min-w-0 flex-col gap-xs'>
                                        <p className='truncate font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                                            {name}
                                        </p>
                                        {details !== '' && (
                                            <p className='break-all font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                                {details}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <button
                                    type='button'
                                    className={smallDangerButtonClass}
                                    aria-label={t('oauth_unlink_aria', { provider: name })}
                                    onClick={() => onUnlink(identity)}
                                >
                                    <Icon name='link_off' className='text-title-md' />
                                    <span>{t('oauth_unlink')}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </AccountCard>
    );
}

interface AvailableCardProps {
    readonly identities: OAuthIdentities;
}

function AvailableProvidersCard({ identities }: AvailableCardProps) {
    const { t } = useT('account');
    const providers: readonly OAuthProvider[] = availableProviders(identities);

    return (
        <AccountCard icon='key' title={t('oauth_available_title')}>
            {providers.length === 0 ? (
                <EmptyBox icon='apps'>
                    {identities.providers.length === 0 ? t('oauth_no_providers') : t('oauth_available_empty')}
                </EmptyBox>
            ) : (
                <ul role='list' className='flex flex-col gap-sm' data-plasma-oauth-available=''>
                    {providers.map((provider) => (
                        <li
                            key={provider.id}
                            className={cn(rowClass, 'flex-row flex-wrap items-center justify-between gap-md')}
                        >
                            <div className='flex min-w-0 items-center gap-md'>
                                <ProviderAvatar name={provider.name} image={null} />
                                <p className='truncate font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                                    {provider.name}
                                </p>
                            </div>
                            <a
                                href={oauthLinkPath(provider)}
                                className={smallPrimaryLinkClass}
                                aria-label={t('oauth_link_aria', { provider: provider.name })}
                                data-plasma-oauth-link={provider.provider_key}
                            >
                                <Icon name='link' className='text-title-md' />
                                <span>{t('oauth_link')}</span>
                            </a>
                        </li>
                    ))}
                </ul>
            )}
        </AccountCard>
    );
}

/**
 * The Stitch "OAuth connections" content of the OAuth account page: the linked sign-in providers
 * and the enabled providers this account can still link. The data is the extension's own OAuth
 * API; linking is a full-page navigation to `/plasma/oauth/{provider_key}/link`, and the redirect
 * back to `/account/oauth` (`?oauth_linked=1` / `?oauth_error=<code>`) is shown as a dismissible
 * notice and removed from the address bar. Unlinking asks for confirmation, then deletes the
 * identity.
 */
export function OAuthSection() {
    const { t, locale } = useT('account');
    const identitiesQuery = useOAuthIdentities();
    const unlink = useUnlinkOAuthIdentity();
    const [notice, setNotice] = useState<OAuthReturn | null>(() => readOAuthReturn(window.location.search));
    const [unlinking, setUnlinking] = useState<OAuthIdentity | null>(null);

    // The result is shown once; drop it from the URL so a refresh does not repeat the notice.
    useEffect(() => {
        clearOAuthReturn();
    }, []);

    const unlinkName = unlinking === null ? '' : (unlinking.provider?.name ?? t('oauth_unknown_provider'));

    const confirmUnlink = () => {
        if (unlinking === null) return;
        const target = unlinking;
        const name = target.provider?.name ?? t('oauth_unknown_provider');

        void unlink
            .mutateAsync(target.id)
            .then(
                () => {
                    toast.success(t('oauth_unlinked', { provider: name }));
                },
                () => {
                    toast.error(t('oauth_unlink_failed'));
                }
            )
            .finally(() => setUnlinking(null));
    };

    const noticeContent =
        notice === null
            ? null
            : notice.kind === 'linked'
              ? t('oauth_linked_notice')
              : t(oauthErrorMessageKey(notice.code));

    return (
        <div className='flex flex-col gap-lg' data-plasma-oauth=''>
            {notice !== null && (
                <AccountAlert
                    tone={notice.kind === 'linked' ? 'success' : 'danger'}
                    role={notice.kind === 'linked' ? 'status' : 'alert'}
                    onDismiss={() => setNotice(null)}
                    dismissLabel={t('dismiss')}
                >
                    {noticeContent}
                </AccountAlert>
            )}

            {identitiesQuery.isPending && (
                <div
                    className='grid grid-cols-1 gap-lg lg:grid-cols-2'
                    role='status'
                    aria-busy='true'
                    aria-label={t('oauth_loading')}
                >
                    <OAuthCardSkeleton />
                    <OAuthCardSkeleton />
                </div>
            )}

            {identitiesQuery.isError && (
                <AccountAlert
                    tone='danger'
                    role='alert'
                    title={t('failed_title')}
                    action={<RetryButton onRetry={() => void identitiesQuery.refetch()} />}
                >
                    {t('oauth_load_error')}
                </AccountAlert>
            )}

            {identitiesQuery.data !== undefined && (
                <div className='grid grid-cols-1 gap-lg lg:grid-cols-2'>
                    <LinkedProvidersCard
                        identities={identitiesQuery.data.data}
                        locale={locale}
                        onUnlink={setUnlinking}
                    />
                    <AvailableProvidersCard identities={identitiesQuery.data} />
                </div>
            )}

            <ConfirmDialog
                open={unlinking !== null}
                onClose={() => {
                    if (!unlink.isPending) setUnlinking(null);
                }}
                title={t('oauth_unlink_title', { provider: unlinkName })}
                description={t('oauth_unlink_description', { provider: unlinkName })}
                confirmLabel={t('oauth_unlink_confirm')}
                cancelLabel={t('cancel')}
                tone='danger'
                pending={unlink.isPending}
                onConfirm={confirmUnlink}
            />
        </div>
    );
}
