import { lazyView } from '@pterodactyl/sdk/theme';

/** The users area: the list page, the form and the standalone invite page. */
export const usersViews = {
    'page.server.users': lazyView(() => import('./UsersPage')),
    'page.server.users.create': lazyView(() => import('./CreateSubuserPage')),
    'server.subusers': lazyView(() => import('./SubuserList')),
    'server.subuserForm': lazyView(() => import('./SubuserForm')),
};
