import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, type SdkServer as Server } from '@pterodactyl/sdk';
import { createTestServer } from '@pterodactyl/sdk/testing';
import { setProviderConfig } from '../core/configStore';
import { usePublishRamUsage } from './ramUsage';
import RamUpgradeAlert from './RamUpgradeAlert';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('../overview/testI18n');

    return { useT: (group: string) => useTestT(group) };
});

const request = vi.spyOn(http, 'request');
const ENABLED = { ram_upgrade_enabled: true, ram_upgrade_threshold: 80 };
const BILLING = { ...ENABLED, billing_enabled: true, billing_url: 'https://billing.example.com/' };
let client: QueryClient;
let uuids = 0;

/** The stats view of the page: it publishes the memory the alert reads. */
function Stats({ value, limit }: { readonly value: number; readonly limit: number }) {
    usePublishRamUsage({ value, limit, alarm: null });

    return null;
}

async function show(
    config: Readonly<Record<string, unknown>>,
    { value = 90, limit = 100, owner = true, stats = true } = {}
) {
    setProviderConfig(config);
    // A dismissal is remembered per server, so every test has its own.
    uuids += 1;
    const base = createTestServer({ owner, uuid: `00000000-0000-4000-8000-${String(uuids).padStart(12, '0')}` });
    const server: Server = base;
    const uuid = server.attributes.uuid;
    const element = (memory: number) => (
        <QueryClientProvider client={client}>
            {stats && <Stats value={memory} limit={limit} />}
            <RamUpgradeAlert source={{ uuid, server }} />
        </QueryClientProvider>
    );
    const view = await act(async () => render(element(value)));
    await waitFor(() => expect(client.isFetching()).toBe(0));

    return { uuid, use: (memory: number) => act(async () => view.rerender(element(memory))) };
}

const alert = () => screen.queryByRole('status');

beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    request.mockReset().mockResolvedValue({ data: { enabled: true, serviceId: ' 42/7 ' } });
});

afterEach(() => {
    cleanup();
    client.clear();
    setProviderConfig({});
});

describe('when it shows', () => {
    test('from the configured share of the limit on', async () => {
        const { use } = await show(ENABLED, { value: 79.9 });
        expect(alert()).toBeNull();

        await use(80);
        expect(alert()).not.toBeNull();

        await use(50);
        expect(alert()).toBeNull();
    });

    test.each([
        ['the setting is off', { ...ENABLED, ram_upgrade_enabled: false }, {}],
        ['memory has no limit', ENABLED, { limit: 0 }],
        ['no stats view is on the page', ENABLED, { stats: false }],
    ])('never when %s', async (_case, config, options) => {
        await show(config, options);

        expect(alert()).toBeNull();
    });

    test('not again after it is dismissed', async () => {
        await show(ENABLED);
        fireEvent.click(screen.getByRole('button', { name: 'Dismiss RAM alert' }));

        expect(alert()).toBeNull();
    });
});

describe('what it says', () => {
    test('the configured title names the alert, with its text', async () => {
        await show({ ...ENABLED, ram_upgrade_title: ' Almost full ', ram_upgrade_text: ' Get more. ' });

        expect(screen.getByRole('status', { name: 'Almost full' }).textContent).toContain('Get more.');
    });

    test('a blank title falls back to the action and a blank text is left out', async () => {
        await show({ ...ENABLED, ram_upgrade_title: ' ', ram_upgrade_text: ' ' });

        expect(screen.getByRole('status', { name: 'Upgrade plan' }).textContent).toBe('Upgrade plan');
        expect(alert()?.querySelector('p')).toBeNull();
    });
});

describe('where it leads', () => {
    const link = () => screen.queryByRole('link', { name: 'Upgrade plan' });

    test('the owner goes to the upgrade page of their service, in a new tab', async () => {
        const { uuid } = await show({ ...BILLING, ram_upgrade_link: '/store' });

        expect(request).toHaveBeenCalledTimes(1);
        expect(request.mock.calls[0]?.[0]).toMatchObject({ method: 'get' });
        expect(request.mock.calls[0]?.[0].url).toBe(`/api/client/servers/${uuid}/extensions/plasma-theme/billing`);
        await waitFor(() =>
            expect(link()?.getAttribute('href')).toBe('https://billing.example.com/services/42%2F7/upgrade')
        );
        expect(link()?.getAttribute('target')).toBe('_blank');
        expect(link()?.getAttribute('rel')).toBe('noopener noreferrer');
    });

    test('a subuser goes to the configured link and billing is not asked', async () => {
        await show({ ...BILLING, ram_upgrade_link: '/store' }, { owner: false });

        expect(request).not.toHaveBeenCalled();
        expect(link()?.getAttribute('href')).toBe('/store');
        expect(link()?.hasAttribute('target')).toBe(false);
    });

    test.each([
        ['the server has no service', () => request.mockResolvedValue({ data: { enabled: true, serviceId: null } })],
        ['billing cannot be reached', () => request.mockRejectedValue(new Error('502'))],
    ])('the configured link is used when %s', async (_case, respond) => {
        respond();
        await show({ ...BILLING, ram_upgrade_link: 'https://shop.example.com' });

        expect(link()?.getAttribute('href')).toBe('https://shop.example.com');
    });

    test('without any link there is no action', async () => {
        await show(ENABLED);

        expect(alert()).not.toBeNull();
        expect(link()).toBeNull();
        expect(request).not.toHaveBeenCalled();
    });
});
