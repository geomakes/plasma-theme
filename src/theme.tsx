import { defineTheme, lazyView } from '@pterodactyl/sdk/theme';
import { accountViews } from './account';
import { registerAdminColumns } from './admin';
import { activityViews } from './activity';
import { authViews } from './auth';
import { backupsViews } from './backups';
import { consoleViews } from './console';
import { setProviderConfig } from './core/configStore';
import { listenForSavedSettings } from './core/liveSettings';
import { registerEditor } from './editor/registerEditor';
import { applyStoredIpPrivacy } from './core/privacy';
import { dashboardViews } from './dashboard';
import { databasesViews } from './databases';
import { filesViews } from './files';
import { networkViews } from './network';
import { overviewViews, registerPlasmaScreens, registerPlasmaServerChrome, registerPlasmaSlots } from './overview';
import { powerViews } from './power';
import { schedulesViews } from './schedules';
import { settingsViews } from './settings';
import { skins } from './skins';
import { startupViews } from './startup';
import { usersViews } from './users';
import { AreaLayout } from './shell/AreaLayout';
import AppLayout from './shell/AppLayout';
import ServerLayout from './shell/ServerLayout';

/**
 * Plasma's entry: the Stitch design (deep obsidian & crimson) — tokens in src/styles/tokens.css, icons in src/icons.tsx, strings in
 * resources/lang/<locale>/messages.php. Views are grouped per area and loaded lazily; the layouts
 * stay eager so the shell paints with the first frame. `setup` stores the provider configuration,
 * registers the `dashboard` screen, the server navigation slots and the server-wide frame sections.
 */
export default defineTheme({
    ui: skins,
    views: {
        ...authViews,
        'app.search': lazyView(() => import('./search/SearchDialog')),
        'layout.app': AppLayout,
        'layout.account': AreaLayout,
        'layout.admin': AreaLayout,
        'layout.server': ServerLayout,
        ...dashboardViews,
        ...overviewViews,
        ...consoleViews,
        ...powerViews,
        ...filesViews,
        ...startupViews,
        ...settingsViews,
        ...databasesViews,
        ...schedulesViews,
        ...backupsViews,
        ...usersViews,
        ...networkViews,
        ...activityViews,
        ...accountViews,
    },
    setup({ config, screens, slots, columns }) {
        setProviderConfig(config);
        listenForSavedSettings();
        applyStoredIpPrivacy();
        registerPlasmaScreens(screens);
        screens.register('account-security', () => import('./account/AccountSecurityPage'));
        screens.register('account-oauth', () => import('./account/AccountOAuthPage'));
        registerPlasmaSlots(slots);
        registerPlasmaServerChrome();
        registerEditor(screens);
        registerAdminColumns(columns);
    },
});
