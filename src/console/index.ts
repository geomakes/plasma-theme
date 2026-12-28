import { lazyView } from '@pterodactyl/sdk/theme';

export const consoleViews = {
    'page.server.console': lazyView(() => import('./ConsolePage')),
    'server.terminal': lazyView(() => import('./ConsoleTerminal')),
    'server.stats': lazyView(() => import('./ServerStats'), 'ServerStats'),
};
