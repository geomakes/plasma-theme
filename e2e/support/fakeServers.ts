import type { Page } from '@playwright/test';
import { sampleResources, sampleServers } from '../../src/editor/v2/preview/sampleServer';

/*
 * The same servers on every panel: a screenshot or an audit must not depend on what the installation
 * holds, and a freshly installed panel has no server at all. Only the server data is made up; the
 * pages, their code and every other request are the panel's own.
 */

const WHEN = '2026-12-20T10:00:00+00:00';

const list = (data: readonly unknown[]) => ({
    object: 'list',
    data,
    meta: {
        pagination: {
            total: data.length,
            count: data.length,
            per_page: 50,
            current_page: 1,
            total_pages: 1,
            links: {},
        },
        backup_count: data.length,
    },
});

const file = (name: string, directory: boolean, size: number) => ({
    object: 'file_object',
    attributes: {
        name,
        mode: directory ? 'drwxr-xr-x' : '-rw-r--r--',
        mode_bits: directory ? '755' : '644',
        size,
        is_file: !directory,
        is_symlink: false,
        mimetype: directory ? 'inode/directory' : 'text/plain; charset=utf-8',
        created_at: WHEN,
        modified_at: WHEN,
    },
});

const PAGES: Readonly<Record<string, readonly unknown[]>> = {
    'files/list': [file('plugins', true, 4096), file('server.properties', false, 1480)],
    databases: [
        {
            object: 'server_database',
            attributes: {
                id: 'db1',
                host: { address: '127.0.0.1', port: 3306 },
                name: 's1_world',
                username: 'u1_world',
                connections_from: '%',
                max_connections: 0,
                relationships: { password: { object: 'database_password', attributes: { password: 'sample' } } },
            },
        },
    ],
    schedules: [
        {
            object: 'server_schedule',
            attributes: {
                id: 1,
                name: 'Nightly restart',
                cron: { day_of_week: '*', day_of_month: '*', month: '*', hour: '4', minute: '0' },
                is_active: true,
                is_processing: false,
                only_when_online: true,
                last_run_at: WHEN,
                next_run_at: WHEN,
                created_at: WHEN,
                updated_at: WHEN,
                relationships: { tasks: { object: 'list', data: [] } },
            },
        },
    ],
    users: [
        {
            object: 'server_subuser',
            attributes: {
                uuid: '7f1f0c9e-0000-4000-8000-0000000000aa',
                username: 'sam',
                email: 'sam@example.com',
                image: 'https://gravatar.com/avatar/0',
                '2fa_enabled': true,
                created_at: WHEN,
                permissions: ['control.console', 'websocket.connect'],
            },
        },
    ],
    backups: [
        {
            object: 'backup',
            attributes: {
                uuid: '7f1f0c9e-0000-4000-8000-0000000000bb',
                is_successful: true,
                is_locked: false,
                name: 'Before the update',
                ignored_files: [],
                checksum: 'sha1:0',
                bytes: 104857600,
                created_at: WHEN,
                completed_at: WHEN,
            },
        },
    ],
    'network/allocations': [
        {
            object: 'allocation',
            attributes: { id: 1, ip: '203.0.113.10', ip_alias: null, port: 25565, notes: 'Main', is_default: true },
        },
    ],
    activity: [],
};

export async function fakeServers(page: Page): Promise<void> {
    const servers = sampleServers([]);
    const find = (url: string) =>
        servers.find(({ server }) =>
            [server.attributes.uuid, server.attributes.identifier].some((id) => url.includes(id))
        );

    await page.route(/\/api\/client\?/, (route) => route.fulfill({ json: list(servers.map(({ server }) => server)) }));
    await page.route(/\/api\/client\/servers\/[^/?]+(?:\/[^?]*)?(?:\?.*)?$/, (route) => {
        const url = new URL(route.request().url());
        const [, path = ''] = /\/servers\/[^/]+\/?(.*)$/.exec(url.pathname) ?? [];
        const sample = find(url.pathname);
        const rows = PAGES[path];
        if (sample === undefined || route.request().method() !== 'GET') return route.abort();
        if (path === '') return route.fulfill({ json: { ...sample.server, meta: sample.server.meta } });
        if (path === 'resources') return route.fulfill({ json: sampleResources(sample) });
        if (path === 'extensions/plasma-theme/announcements') return route.fulfill({ json: { data: [] } });
        if (path === 'activity/filters') return route.fulfill({ json: { data: { events: [], actors: [] } } });
        if (path === 'startup') {
            return route.fulfill({
                json: {
                    object: 'list',
                    data: [
                        {
                            object: 'egg_variable',
                            attributes: {
                                name: 'Server jar file',
                                description: 'The jar the server starts.',
                                env_variable: 'SERVER_JARFILE',
                                default_value: 'server.jar',
                                server_value: 'server.jar',
                                is_editable: true,
                                rules: 'required|string',
                            },
                        },
                    ],
                    meta: {
                        startup_command: sample.server.attributes.invocation,
                        docker_images: { 'Java 21': sample.server.attributes.docker_image },
                        raw_startup_command: sample.server.attributes.invocation,
                    },
                },
            });
        }

        // The console's websocket and anything not listed: an unreachable node.
        return rows === undefined ? route.abort() : route.fulfill({ json: list(rows) });
    });
    await page.route(/\/extensions\/plasma-theme\/folders$/, (route) =>
        route.fulfill({ json: { data: [], server_ids_in_folders: [] } })
    );
    await page.route(/\/extensions\/plasma-theme\/egg-images$/, (route) => route.fulfill({ json: { data: {} } }));
}
