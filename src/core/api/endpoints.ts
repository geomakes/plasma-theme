import { EXTENSION_ID, ROOT_ROUTE_PREFIX } from '../extension';

/*
 * Path builders for the four route groups the panel mounts for this extension
 * (app/Extensions/ExtensionProvider.php: client, server, admin, root) and the panel-core settings
 * endpoints. Feature owners build their endpoint functions on these; nothing else spells a prefix.
 */

function join(base: string, path: string): string {
    const relative = path.replace(/^\/+/, '');

    return relative === '' ? base : `${base}/${relative}`;
}

/** `/api/client/extensions/plasma-theme/<path>`: any signed-in user. */
export function clientApiPath(path = ''): string {
    return join(`/api/client/extensions/${EXTENSION_ID}`, path);
}

/** `/api/client/servers/<server>/extensions/plasma-theme/<path>`: users with access to the server. */
export function serverApiPath(server: string, path = ''): string {
    return join(`/api/client/servers/${encodeURIComponent(server)}/extensions/${EXTENSION_ID}`, path);
}

/** `/api/admin/extensions/plasma-theme/<path>`: root admins. */
export function adminApiPath(path = ''): string {
    return join(`/api/admin/extensions/${EXTENSION_ID}`, path);
}

/** `/plasma/<path>`: the public `web` routes (OAuth, registration). */
export function rootPath(path = ''): string {
    return join(`/${ROOT_ROUTE_PREFIX}`, path);
}

/** Panel core: the provider settings of this extension (GET schema+values, PATCH values). */
export function adminExtensionSettingsPath(): string {
    return `/api/admin/extensions/${EXTENSION_ID}/settings`;
}

/** Panel core: this theme's settings (GET, PATCH) or one image setting's upload (POST, DELETE). */
export function adminThemeSettingsPath(imageSetting?: string): string {
    const base = `/api/admin/themes/${EXTENSION_ID}/settings`;

    return imageSetting === undefined ? base : `${base}/${encodeURIComponent(imageSetting)}/image`;
}
