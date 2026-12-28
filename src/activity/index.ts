import { lazyView } from '@pterodactyl/sdk/theme';

/**
 * The activity area: the server activity page and the shared `activity.log` block every scope
 * (server, account, admin) renders. The account page itself belongs to the account area, which
 * mounts `<View name='activity.log' scope='account' />`.
 */
export const activityViews = {
    'page.server.activity': lazyView(() => import('./ServerActivityPage')),
    'activity.log': lazyView(() => import('./ActivityLog')),
};
