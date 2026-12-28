import { expect, test } from 'vitest';
import { sampleResources, sampleServers, type SampleServer } from './sampleServer';

function eggOf({ server }: SampleServer): string | null {
    const { relationships } = server.attributes as unknown as {
        readonly relationships: { readonly egg?: { readonly attributes: { readonly uuid: string } } };
    };

    return relationships.egg?.attributes.uuid ?? null;
}

test('the sample servers share out the eggs that have artwork', () => {
    expect(sampleServers([]).map(eggOf)).toEqual([null, null, null]);
    expect(sampleServers(['a']).map(eggOf)).toEqual(['a', 'a', 'a']);
    expect(sampleServers(['a', 'b']).map(eggOf)).toEqual(['a', 'b', 'a']);
});

test('the sample servers are different servers in different states', () => {
    const servers = sampleServers([]);

    expect(new Set(servers.map(({ server }) => server.attributes.uuid)).size).toBe(3);
    expect(servers.map(({ usage }) => usage.state)).toEqual(['running', 'starting', 'offline']);
});

test('the resources report the usage of their server', () => {
    const [server] = sampleServers([]);
    const { attributes } = sampleResources(server);

    expect(attributes.current_state).toBe('running');
    expect(attributes.resources).toMatchObject({
        cpu_absolute: server.usage.cpu,
        memory_bytes: server.usage.memory,
        disk_bytes: server.usage.disk,
    });
});
