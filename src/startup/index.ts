import { lazyView, type ThemeViews } from '@pterodactyl/sdk/theme';

/**
 * The server Startup views, ready to spread into the theme's `views`: the page and its startup
 * command, Docker image and environment variables blocks. All are `lazyView`s so the startup
 * screen only loads when its route opens.
 */
export const startupViews = {
    'page.server.startup': lazyView(() => import('./StartupPage')),
    'server.startup.command': lazyView(() => import('./StartupCommand')),
    'server.startup.image': lazyView(() => import('./StartupImage')),
    'server.startup.variables': lazyView(() => import('./StartupVariables')),
} satisfies ThemeViews;
