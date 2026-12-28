import { useState } from 'react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { readAuth, useProviderConfig } from '../core/config';
import { usePlasmaSettings } from '../core/themeSettings';
import { useT } from '../i18n';
import { AuthLanguageSelect } from './AuthLanguageSelect';
import { useAuthBrand } from './authBrand';
import { AuthWordmark } from './AuthWordmark';
import { installPlasmaCaptchaInterceptor } from './captchaInterceptor';
import { LoginForm } from './LoginForm';
import { LoginArt } from './LoginArt';
import { RegisterForm } from './RegisterForm';
import { ThemeToggle } from './ThemeToggle';
import { cn } from '../ui/cn';

// The engine's login body is JSON built from the model; the interceptor attaches the Plasma token.
installPlasmaCaptchaInterceptor();

function wantsRegister(): boolean {
    return new URLSearchParams(window.location.search).get('register') === '1';
}

function setRegisterParam(on: boolean): void {
    const url = new URL(window.location.href);
    if (on) url.searchParams.set('register', '1');
    else url.searchParams.delete('register');
    window.history.replaceState(window.history.state, '', url);
}

/** The form's frame in each `login_page` layout; `split_card` draws its own card around art and form. */
const FORM_FRAME = {
    split_left: 'max-w-[380px] py-2xl',
    minimal: 'max-w-[380px] py-2xl',
    centered:
        'my-2xl max-w-[444px] rounded-lg border border-light-outline bg-light-surface-container p-xl dark:border-dark-outline dark:bg-dark-surface-container sm:p-2xl',
} as const;

/**
 * `page.auth.login`: the Stitch game-marquee screen. The left column holds the wordmark and theme
 * button, the form (or the inline register form when `registration_enabled` and `?register=1`) and
 * "Powered by Pterodactyl"; the right column is the tilted poster marquee, hidden below `lg`.
 * The design's language button is omitted: Panel v2 exposes no client-side language switch.
 */
export default function LoginPage({ model, className }: ViewProps<'page.auth.login'>) {
    const config = useProviderConfig();
    const auth = readAuth(config);
    const brand = useAuthBrand();
    const { t } = useT('login');
    const {
        auth_background_image: authBg,
        auth_overlay_darkness: authOverlay,
        login_page: layout,
    } = usePlasmaSettings();
    const [registering, setRegistering] = useState(() => auth.registrationEnabled && wantsRegister());
    const [autoFocusLogin, setAutoFocusLogin] = useState(false);
    const showRegister = auth.registrationEnabled && registering;

    const openRegister = (): void => {
        setRegistering(true);
        setAutoFocusLogin(false);
        setRegisterParam(true);
    };

    const backToLogin = (): void => {
        setRegistering(false);
        setAutoFocusLogin(true);
        setRegisterParam(false);
    };

    const form = showRegister ? (
        <RegisterForm auth={auth} onBack={backToLogin} />
    ) : (
        <LoginForm
            model={model}
            auth={auth}
            onRegister={auth.registrationEnabled ? openRegister : null}
            autoFocus={autoFocusLogin}
        />
    );

    return (
        <div
            className={cn(
                'relative min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 overflow-hidden',
                'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface',
                'font-body antialiased selection:bg-light-primary/25 dark:selection:bg-dark-primary/25',
                className
            )}
            data-plasma-login=''
            data-plasma-login-step={showRegister ? 'register' : 'login'}
        >
            {/* Left column: sign-in form panel. Its only glow is the top-left one: a second one at the
                bottom right was cut by the column's edge and drew the seam with the poster cards. */}
            <div
                className={cn(
                    layout === 'split_left' ? 'lg:col-span-6' : 'lg:col-span-12',
                    'relative flex flex-col justify-between p-xl lg:p-2xl z-10 overflow-hidden',
                    authBg === null && 'bg-light-surface dark:bg-dark-surface'
                )}
            >
                {authBg !== null && (
                    <div
                        className='pointer-events-none absolute inset-0'
                        aria-hidden='true'
                        data-plasma-auth-background=''
                    >
                        <div
                            className='absolute inset-0 bg-cover bg-center'
                            style={{ backgroundImage: `url("${authBg}")` }}
                        />
                        <div className='absolute inset-0 bg-black' style={{ opacity: authOverlay / 100 }} />
                    </div>
                )}
                {layout !== 'minimal' && (
                    <div
                        className='plasma-orb-a pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-light-primary/10 dark:bg-dark-primary/10 blur-3xl'
                        aria-hidden='true'
                    />
                )}

                <header className='relative z-10 flex items-center justify-between gap-md'>
                    <AuthWordmark brand={brand} />
                    <div className='flex items-center gap-sm'>
                        <AuthLanguageSelect />
                        <ThemeToggle />
                    </div>
                </header>

                {layout === 'split_card' ? (
                    <section className='relative z-10 mx-auto my-2xl grid w-full max-w-[960px] overflow-hidden rounded-lg border border-light-outline bg-light-surface-container dark:border-dark-outline dark:bg-dark-surface-container md:min-h-[600px] md:grid-cols-2'>
                        <LoginArt fade='end' className='min-h-0 md:block lg:col-span-1' />
                        <div className='flex flex-col justify-center gap-xl p-xl md:p-2xl'>{form}</div>
                    </section>
                ) : (
                    <div className={cn('relative z-10 mx-auto flex w-full flex-col gap-xl', FORM_FRAME[layout])}>
                        {form}
                    </div>
                )}

                <footer className='relative z-10 w-full max-w-[380px] mx-auto'>
                    <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('powered_by')}
                    </span>
                </footer>
            </div>

            {layout === 'split_left' && <LoginArt fade='start' />}
        </div>
    );
}
