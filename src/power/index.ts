import { lazyView } from '@pterodactyl/sdk/theme';

export const powerViews = {
    'server.power': lazyView(() => import('./PowerControls')),
};
