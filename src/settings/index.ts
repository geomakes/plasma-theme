import { lazyView, type ThemeViews } from '@pterodactyl/sdk/theme';

/**
 * The server Settings views, ready to spread into the theme's `views`: the tabbed page and its
 * rename, server information, SFTP access and reinstall blocks. All are `lazyView`s so the
 * settings screen only loads when its route opens.
 */
export const settingsViews = {
    'page.server.settings': lazyView(() => import('./SettingsPage')),
    'server.rename': lazyView(() => import('./ServerRename')),
    'server.debug': lazyView(() => import('./ServerDebug')),
    'server.sftp': lazyView(() => import('./ServerSftp')),
    'server.reinstall': lazyView(() => import('./ServerReinstall')),
} satisfies ThemeViews;
