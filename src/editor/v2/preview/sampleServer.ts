import type { SdkServer as Server, SdkServerResources as ServerResources } from '@pterodactyl/sdk';
import type { ServerRunState } from '@pterodactyl/sdk/theme';

const GIB = 1024 ** 3;

export const SAMPLE_USER_UUID = '7f1f0c9e-0000-4000-8000-000000000000';

/** What a sample server is using; the pages derive every number they show from it. */
export interface SampleUsage {
    readonly state: ServerRunState;
    readonly cpu: number;
    readonly memory: number;
    readonly disk: number;
}

export interface SampleServer {
    readonly server: Server;
    readonly usage: SampleUsage;
}

function sample(
    index: number,
    name: string,
    identifier: string,
    description: string,
    usage: SampleUsage,
    eggUuid: string | null
): SampleServer {
    // An address reserved for documentation (RFC 5737): it can never be somebody's server.
    const ip = '203.0.113.10';

    return {
        usage,
        server: {
            object: 'server',
            attributes: {
                identifier,
                uuid: `7f1f0c9e-0000-4000-8000-00000000000${index}`,
                __deprecated_uuid_short: identifier,
                server_identifier: identifier,
                internal_id: index,
                server_owner: true,
                name,
                node: 'Paris 01',
                is_node_under_maintenance: false,
                upload_size: 100,
                sftp_details: { ip: 'node.example.com', port: 2022 },
                description,
                limits: { memory: 4096, swap: 0, disk: 51200, io: 500, cpu: 200, threads: null, oom_disabled: true },
                invocation: 'java -Xms128M -Xmx4096M -jar server.jar',
                docker_image: 'ghcr.io/pterodactyl/yolks:java_21',
                egg_features: [],
                egg_tags: ['minecraft'],
                feature_limits: { databases: 2, allocations: 2, backups: 5 },
                status: null,
                is_suspended: false,
                is_installing: false,
                is_transferring: false,
                skip_scripts: false,
                relationships: {
                    allocations: {
                        object: 'list',
                        data: [
                            {
                                object: 'allocation',
                                attributes: {
                                    id: index,
                                    ip,
                                    ip_alias: null,
                                    port: 25564 + index,
                                    notes: null,
                                    is_default: true,
                                },
                            },
                        ],
                    },
                    ...(eggUuid === null ? {} : { egg: { object: 'egg', attributes: { uuid: eggUuid } } }),
                },
            },
            meta: { is_server_owner: true, user_permissions: ['*'] },
        } as Server,
    };
}

/** The preview's servers. `eggUuids` are eggs with artwork, so an uploaded image shows on the cards. */
export function sampleServers(eggUuids: readonly string[]): readonly [SampleServer, ...SampleServer[]] {
    const egg = (index: number) => (eggUuids.length === 0 ? null : (eggUuids[index % eggUuids.length] ?? null));

    return [
        sample(
            1,
            'Survival SMP',
            'survival',
            'Main survival world',
            { state: 'running', cpu: 42.3, memory: 3.44 * GIB, disk: 18.4 * GIB },
            egg(0)
        ),
        sample(
            2,
            'Skyblock Hub',
            'skyblock',
            'Islands and lobby',
            { state: 'starting', cpu: 18, memory: 1.92 * GIB, disk: 9.1 * GIB },
            egg(1)
        ),
        sample(
            3,
            'Creative Plots',
            'creative',
            'Free building',
            { state: 'offline', cpu: 0, memory: 0, disk: 6.2 * GIB },
            egg(2)
        ),
    ];
}

export function sampleResources({ usage }: SampleServer): ServerResources {
    return {
        object: 'stats',
        attributes: {
            current_state: usage.state,
            is_suspended: false,
            resources: {
                memory_bytes: usage.memory,
                cpu_absolute: usage.cpu,
                disk_bytes: usage.disk,
                network_rx_bytes: 1.2 * 1024 ** 2,
                network_tx_bytes: 640 * 1024,
                uptime: ((3 * 24 + 4) * 60 + 12) * 60_000,
            },
        },
    };
}
