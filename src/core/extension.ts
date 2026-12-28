import type { ExtensionId } from '../theme-types';

/** The manifest id: every extension API path and the theme settings endpoint are named after it. */
export const EXTENSION_ID = 'plasma-theme' satisfies ExtensionId;

/** The `theme-editor` screen of extension.json. */
export const THEME_EDITOR_PATH = '/panel/plasma';

/** The manifest's `routes.root` prefix: OAuth, registration and other public routes. */
export const ROOT_ROUTE_PREFIX = 'plasma';
