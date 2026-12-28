import type { ComponentType } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { renderWithTheme } from '@pterodactyl/sdk/testing';
import { PanelHostContext, type PanelHost } from '../../../core/panelHost';
import { sampleResources, sampleServers, type SampleServer } from './sampleServer';
import { sampleApp, sampleCard, sampleServerLayout, sampleUser, sampleViews } from './sampleViews';

vi.mock('../../../i18n', () => {
    const translation = { locale: 'en', t: (key: string) => key };

    return { useT: () => translation, intlLocale: () => 'en' };
});

afterEach(() => cleanup());

const servers = sampleServers([]);
const [first, second] = servers as readonly [SampleServer, SampleServer];

function withUsage(usage: Partial<SampleServer['usage']>, limits: object = {}): SampleServer {
    const attributes = { ...first.server.attributes, limits: { ...first.server.attributes.limits, ...limits } };

    return { usage: { ...first.usage, ...usage }, server: { ...first.server, attributes } };
}

test.each([
    [160, null],
    [161, 'warning'],
    [180, 'warning'],
    [181, 'danger'],
])('a card using %i%% of its 200%% CPU limit has the alarm %j', (cpu, alarm) => {
    expect(sampleCard(withUsage({ cpu })).state.cpu).toEqual({ value: cpu, limit: 200, alarm });
});

test('an unlimited resource never raises an alarm', () => {
    expect(sampleCard(withUsage({ cpu: 900 }, { cpu: 0 })).state.cpu).toEqual({ value: 900, limit: 0, alarm: null });
});

test('memory and disk limits are given in bytes', () => {
    const { memory, disk } = sampleCard(first).state;

    expect(memory.limit).toBe(4096 * 1024 ** 2);
    expect(disk.limit).toBe(51200 * 1024 ** 2);
});

test('the server navigation points every page at the sample server', () => {
    const { items } = sampleServerLayout(first).nav;

    expect(items.map(({ order }) => order)).toEqual(items.map((_, index) => index));
    expect(items.filter(({ exact }) => exact).map(({ id }) => id)).toEqual(['index']);
    for (const { destination } of items) expect(destination).toMatchObject({ params: { id: 'survival' } });
});

test('the app model carries the scheme and the logo being edited', () => {
    expect(sampleApp({ kind: 'dashboard' }, 'light', '/logo.svg')).toMatchObject({
        scheme: 'light',
        preference: 'light',
        brand: { name: 'Plasma', logoUrl: '/logo.svg' },
    });
});

test('each card shows its own server, and an unknown server the usage of the sample', () => {
    const views = sampleViews(first, servers);
    const Card = views['dashboard.serverCard'] as unknown as ComponentType<{ readonly server: SampleServer['server'] }>;
    const host: PanelHost = {
        pathname: '/',
        window,
        scheme: 'dark',
        user: sampleUser,
        server: first.server,
        resources: sampleResources(first),
        views,
        slots: {},
    };
    const draw = (server: SampleServer['server']) =>
        renderWithTheme(
            <PanelHostContext value={host}>
                <Card server={server} />
            </PanelHostContext>
        );

    draw(second.server);
    expect(screen.getByText('Skyblock Hub')).not.toBeNull();
    expect(screen.queryByText('Survival SMP')).toBeNull();
    cleanup();

    draw({ ...second.server, attributes: { ...second.server.attributes, uuid: 'unknown' } });
    expect(screen.getByText('Survival SMP')).not.toBeNull();
});
