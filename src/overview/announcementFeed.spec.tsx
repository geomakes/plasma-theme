import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { http } from '@pterodactyl/sdk';
import { splitByPlacement, useAnnouncements, type Announcement } from './announcementFeed';

const announcement: Announcement = {
    id: 1,
    enabled: true,
    variation: 'split',
    placement: 'topbar',
    type: 'info',
    icon: null,
    title: 'Hello',
    text: null,
    button_label: null,
    button_link: null,
    is_permanent: true,
    expires_at: null,
    order: 0,
};
const request = vi.spyOn(http, 'request');
let client: QueryClient;

beforeEach(() => {
    request.mockReset();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
    cleanup();
    client.clear();
});

const read = (uuid: string) =>
    renderHook(() => useAnnouncements(uuid), {
        wrapper: ({ children }: { readonly children: ReactNode }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    }).result;

test('reads the announcements of one server', async () => {
    request.mockResolvedValue({ data: { data: [announcement] } });
    const result = read('server-uuid');

    await waitFor(() => expect(result.current.data).toEqual([announcement]));
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        method: 'get',
        url: '/api/client/servers/server-uuid/extensions/plasma-theme/announcements',
    });
});

test('asks nothing while the server is unknown', () => {
    expect(read('').current.fetchStatus).toBe('idle');
    expect(request).not.toHaveBeenCalled();
});

test('an answer of another shape is an error, not an empty list', async () => {
    request.mockResolvedValue({ data: { data: [{ id: 'one' }] } });
    const result = read('server-uuid');

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
});

test('only topbar announcements go to the strip; any other placement is a card', () => {
    const above = { ...announcement, id: 2, placement: 'above-content' };
    const unknown = { ...announcement, id: 3, placement: 'elsewhere' };

    expect(splitByPlacement([above, announcement, unknown])).toEqual({
        strip: [announcement],
        cards: [above, unknown],
    });
});
