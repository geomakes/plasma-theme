import { lazyView } from '@pterodactyl/sdk/theme';

/** The network area: the page plus its allocations block, both loaded on demand. */
export const networkViews = {
    'page.server.network': lazyView(() => import('./NetworkPage')),
    'server.allocations': lazyView(() => import('./Allocations')),
};
