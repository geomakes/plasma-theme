import { Icon } from '../icons';
import { useT } from '../i18n';
import { oauthStartPath, useOAuthProviders } from './oauth';
import { authSecondaryButtonClass } from './styles';

/**
 * The optional "Continue with …" sign-in links: `GET /plasma/oauth/providers`, each anchored to its
 * `/plasma/oauth/{key}` start path. Providers are an extra path, never the only one: while they
 * load, or when the endpoint fails or has none, the block renders nothing at all (not a lonesome
 * "or" divider). Provider names come from the panel and are not translated.
 */
export function OAuthButtons() {
    const { t } = useT('login');
    const { data: providers = [] } = useOAuthProviders();

    if (providers.length === 0) return null;

    return (
        <>
            <div className='flex items-center gap-md' data-plasma-divider='oauth'>
                <div
                    className='flex-1 border-t border-light-outline dark:border-dark-outline'
                    role='separator'
                    aria-orientation='horizontal'
                />
                <span className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('or')}
                </span>
                <div
                    className='flex-1 border-t border-light-outline dark:border-dark-outline'
                    role='separator'
                    aria-orientation='horizontal'
                />
            </div>
            <div className='flex flex-col gap-sm' data-plasma-oauth=''>
                {providers.map((provider) => (
                    <a
                        key={provider.provider_key}
                        href={oauthStartPath(provider)}
                        className={`${authSecondaryButtonClass} plasma-auth-oauth-link`}
                    >
                        <Icon name='terminal' className='text-title-md text-light-primary dark:text-dark-primary' />
                        <span>{t('oauth_continue', { provider: provider.name })}</span>
                    </a>
                ))}
            </div>
        </>
    );
}
