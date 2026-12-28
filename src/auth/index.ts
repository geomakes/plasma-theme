import { lazyView, type ThemeViews } from '@pterodactyl/sdk/theme';
import AuthLayout from './AuthLayout';

/**
 * The auth views, ready to spread into `defineTheme({ views })`:
 *
 *     views: { ...authViews, ...otherAreas }
 *
 * `layout.auth` stays eager (it renders before anything else and must not wait for a chunk); every
 * page is a `lazyView`, so the entry does not pull in zod, the poster marquee, the captcha widget
 * or the registration code.
 */
export const authViews = {
    'layout.auth': AuthLayout,
    'page.auth.login': lazyView(() => import('./LoginPage')),
    'page.auth.checkpoint': lazyView(() => import('./CheckpointPage')),
    'page.auth.password': lazyView(() => import('./ForgotPasswordPage')),
    'page.auth.passwordReset': lazyView(() => import('./ResetPasswordPage')),
} satisfies ThemeViews;

export { AuthLayout };
