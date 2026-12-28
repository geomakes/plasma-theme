import { afterEach, describe, expect, test, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { queryClient } from '@pterodactyl/sdk';
import { getRawProviderConfig, setProviderConfig } from './configStore';
import { listenForSavedSettings, publishSavedChange } from './liveSettings';
import { resetThemeOverlay } from './themeOverlay';

afterEach(() => {
    resetThemeOverlay();
    setProviderConfig({});
    vi.restoreAllMocks();
});

test('a save shows in this page and reaches the other tabs; their saves show here', async () => {
    const otherTab = new BroadcastChannel('plasma-theme:saved');
    const received = new Promise<unknown>((resolve) => {
        otherTab.onmessage = ({ data }) => resolve(data);
    });
    listenForSavedSettings();

    publishSavedChange({ theme: { dashboard_grid: 'three' }, provider: { site_name: 'Here' } });
    expect(document.documentElement.getAttribute('data-plasma-grid')).toBe('three');
    expect(getRawProviderConfig().site_name).toBe('Here');
    expect(await received).toEqual({ theme: { dashboard_grid: 'three' }, provider: { site_name: 'Here' } });

    otherTab.postMessage({ theme: { dashboard_grid: 'stacked' }, provider: { site_name: 'There' } });
    await vi.waitFor(() => expect(getRawProviderConfig().site_name).toBe('There'));
    expect(document.documentElement.getAttribute('data-plasma-grid')).toBe('stacked');
    otherTab.close();
});

test('changed content refetches the theme queries but not the editor or panel ones', () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    publishSavedChange({ content: true });

    const predicate = invalidate.mock.calls[0]?.[0]?.predicate;
    const matches = (scope: string) => predicate?.({ queryKey: [scope, 'x'] } as never);
    expect(matches('plasma')).toBe(true);
    expect(matches('plasma-theme')).toBe(true);
    expect(matches('plasma-editor')).toBe(false);
    expect(matches('servers')).toBe(false);
});

test('a save changes only the parts it names', () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();
    setProviderConfig({ site_name: 'Before' });

    publishSavedChange({ theme: { dashboard_grid: 'three' } });
    expect(document.documentElement.getAttribute('data-plasma-grid')).toBe('three');
    expect(getRawProviderConfig()).toEqual({ site_name: 'Before' });

    publishSavedChange({ provider: { site_name: 'After' } });
    expect(document.documentElement.getAttribute('data-plasma-grid')).toBe('three');
    expect(getRawProviderConfig()).toEqual({ site_name: 'After' });
    expect(invalidate).not.toHaveBeenCalled();
});

describe('messages of other tabs', () => {
    /** A page that has just loaded: the module follows the channel once per page. */
    async function freshPage() {
        const channels: { readonly name: string; receive?: (event: { data: unknown }) => void }[] = [];
        class FakeChannel {
            readonly postMessage = posted;
            private readonly entry: (typeof channels)[number];
            constructor(name: string) {
                this.entry = { name };
                channels.push(this.entry);
            }
            addEventListener(type: string, listener: (event: { data: unknown }) => void) {
                if (type === 'message') this.entry.receive = listener;
            }
        }
        const posted = vi.fn();
        vi.stubGlobal('BroadcastChannel', FakeChannel);
        vi.resetModules();
        const [live, store, overlay, sdk] = await Promise.all([
            import('./liveSettings'),
            import('./configStore'),
            import('./themeOverlay'),
            import('@pterodactyl/sdk'),
        ]);
        const invalidate = vi.spyOn(sdk.queryClient, 'invalidateQueries').mockResolvedValue();

        const themeValues = () => {
            const { result, unmount } = renderHook(() => overlay.useThemeOverlay());
            unmount();

            return result.current;
        };

        return { live, store, themeValues, channels, posted, invalidate };
    }

    afterEach(() => {
        vi.unstubAllGlobals();
        document.documentElement.removeAttribute('data-plasma-grid');
    });

    test('the page opens one channel however often setup runs', async () => {
        const { live, channels } = await freshPage();

        live.listenForSavedSettings();
        live.listenForSavedSettings();

        expect(channels.map(({ name }) => name)).toEqual(['plasma-theme:saved']);
    });

    test('content saved elsewhere refetches here; only a literal true counts', async () => {
        const { live, channels, invalidate } = await freshPage();
        live.listenForSavedSettings();

        channels[0]?.receive?.({ data: { content: 'yes' } });
        expect(invalidate).not.toHaveBeenCalled();

        channels[0]?.receive?.({ data: { content: true } });
        expect(invalidate).toHaveBeenCalledTimes(1);
    });

    test('malformed messages change nothing', async () => {
        const { live, store, themeValues, channels, invalidate } = await freshPage();
        store.setProviderConfig({ site_name: 'Here' });
        const before = store.getRawProviderConfig();
        live.listenForSavedSettings();

        for (const data of [null, 'text', ['list'], { theme: 'dark', provider: ['x'] }]) {
            channels[0]?.receive?.({ data });
        }

        // Not even published again: readers would render for nothing.
        expect(store.getRawProviderConfig()).toBe(before);
        expect(themeValues()).toBeNull();
        expect(invalidate).not.toHaveBeenCalled();
    });

    test('a received save is applied but not sent back to the other tabs', async () => {
        const { live, store, channels, posted } = await freshPage();
        live.listenForSavedSettings();

        channels[0]?.receive?.({ data: { theme: { dashboard_grid: 'three' }, provider: { site_name: 'There' } } });

        expect(store.getRawProviderConfig()).toEqual({ site_name: 'There' });
        expect(document.documentElement.getAttribute('data-plasma-grid')).toBe('three');
        expect(posted).not.toHaveBeenCalled();
    });

    test('a browser without BroadcastChannel still shows its own saves', async () => {
        const { live, store } = await freshPage();
        vi.stubGlobal('BroadcastChannel', undefined);
        live.listenForSavedSettings();

        live.publishSavedChange({ provider: { site_name: 'Here' } });

        expect(store.getRawProviderConfig().site_name).toBe('Here');
    });
});
