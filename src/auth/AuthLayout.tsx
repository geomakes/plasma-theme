import { Main, type ViewProps } from '@pterodactyl/sdk/theme';
import { useCopyrightText, useRawProviderConfig } from '../core/configStore';
import { useT } from '../i18n';
import { AuthBrandContext, resolveAuthBrand } from './authBrand';
import { AuthWordmark } from './AuthWordmark';
import { ThemeToggle } from './ThemeToggle';
import { cn } from '../ui/cn';

/**
 * `layout.auth`: the frame around every signed-out page. It paints the Stitch canvas (background,
 * ambient orb, top wordmark and theme toggle, a centred column). The login page draws its own
 * full-screen split, the same wordmark included; `plasma-auth-frame:has([data-plasma-login])` in
 * auth.css hides this frame's chrome and lets that split span the viewport.
 *
 * It stays eager: the brand comes from `model.brand` and the raw provider config, never from zod.
 */
export default function AuthLayout({ model, className, children }: ViewProps<'layout.auth'>) {
    const brand = resolveAuthBrand(model.brand, useRawProviderConfig());
    const copyright = useCopyrightText();
    const { t } = useT('login');

    return (
        <AuthBrandContext.Provider value={model.brand}>
            <div
                className={cn(
                    'plasma-auth-frame relative flex min-h-dvh flex-col overflow-hidden',
                    'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface',
                    'font-body antialiased selection:bg-light-primary/25 dark:selection:bg-dark-primary/25',
                    className
                )}
                data-plasma-auth-layout=''
            >
                <div
                    className='plasma-auth-layout-orb plasma-orb-a pointer-events-none absolute -top-32 -left-32 z-0 w-96 h-96 rounded-full bg-light-primary/10 dark:bg-dark-primary/10 blur-3xl'
                    aria-hidden='true'
                />

                <header className='plasma-auth-layout-chrome relative z-10 flex items-center justify-between gap-md p-xl lg:p-2xl'>
                    <AuthWordmark brand={brand} />
                    <ThemeToggle />
                </header>

                <Main className='plasma-auth-layout-main relative z-10 flex flex-1 flex-col items-center justify-center px-xl pb-2xl'>
                    <div className='plasma-auth-layout-body w-full max-w-[380px]'>{children}</div>
                </Main>

                <footer className='plasma-auth-layout-chrome relative z-10 w-full max-w-[380px] mx-auto px-xl pb-xl text-center lg:px-0 lg:pb-2xl'>
                    <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {copyright ?? t('powered_by')}
                    </span>
                </footer>
            </div>
        </AuthBrandContext.Provider>
    );
}
