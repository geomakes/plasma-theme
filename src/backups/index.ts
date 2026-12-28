import { lazyView } from '@pterodactyl/sdk/theme';

/** The backups area: the page plus its list block, both loaded on demand. */
export const backupsViews = {
    'page.server.backups': lazyView(() => import('./BackupsPage')),
    'server.backups': lazyView(() => import('./Backups')),
};
