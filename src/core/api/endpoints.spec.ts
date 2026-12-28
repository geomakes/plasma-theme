import { expect, test } from 'vitest';
import {
    adminApiPath,
    adminExtensionSettingsPath,
    adminThemeSettingsPath,
    clientApiPath,
    rootPath,
    serverApiPath,
} from './endpoints';

test('builds each route group of the extension', () => {
    expect(clientApiPath('links')).toBe('/api/client/extensions/plasma-theme/links');
    expect(clientApiPath('/folders/3')).toBe('/api/client/extensions/plasma-theme/folders/3');
    expect(clientApiPath()).toBe('/api/client/extensions/plasma-theme');
    expect(serverApiPath('a1b2c3d4', 'trash')).toBe('/api/client/servers/a1b2c3d4/extensions/plasma-theme/trash');
    expect(adminApiPath('egg-images/5')).toBe('/api/admin/extensions/plasma-theme/egg-images/5');
    expect(rootPath('oauth/providers')).toBe('/plasma/oauth/providers');
});

test('builds the panel-core settings endpoints', () => {
    expect(adminExtensionSettingsPath()).toBe('/api/admin/extensions/plasma-theme/settings');
    expect(adminThemeSettingsPath()).toBe('/api/admin/themes/plasma-theme/settings');
    expect(adminThemeSettingsPath('logo_dark')).toBe('/api/admin/themes/plasma-theme/settings/logo_dark/image');
});

test('encodes a server identifier', () => {
    expect(serverApiPath('a/b')).toBe('/api/client/servers/a%2Fb/extensions/plasma-theme');
});
