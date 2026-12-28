import { lazyView } from '@pterodactyl/sdk/theme';

export const overviewViews = {
    'server.graphs': lazyView(() => import('./ServerCharts')),
};

export { registerPlasmaScreens, registerPlasmaSlots, registerPlasmaServerChrome } from './serverChrome';
