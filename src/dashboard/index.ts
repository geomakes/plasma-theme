import { lazyView } from '@pterodactyl/sdk/theme';

export const dashboardViews = {
    'dashboard.serverList': lazyView(() => import('./ServerList')),
    'dashboard.serverCard': lazyView(() => import('./ServerCard')),
    'dashboard.serverCard.identity': lazyView(() => import('./ServerCard'), 'ServerCardIdentity'),
    'dashboard.serverCard.address': lazyView(() => import('./ServerCard'), 'ServerCardAddress'),
    'dashboard.serverCard.metrics': lazyView(() => import('./ServerCard'), 'ServerCardMetrics'),
};
