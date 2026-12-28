import { lazyView } from '@pterodactyl/sdk/theme';

/** The databases area: the page plus its block, both loaded on demand. */
export const databasesViews = {
    'page.server.databases': lazyView(() => import('./DatabasesPage')),
    'server.databases': lazyView(() => import('./Databases')),
};
