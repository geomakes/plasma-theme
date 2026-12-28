import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { BackupListModel } from '@pterodactyl/sdk/theme';
import { useLiveBackups } from './useLiveBackups';

const fetchBackups = vi.hoisted(() => vi.fn(async (_uuid: string, _page: number) => ({ data: [] })));
const current = vi.hoisted((): { uuid: string | undefined } => ({ uuid: 'server-uuid' }));

vi.mock('@pterodactyl/sdk', () => ({
    useCurrentServerUuid: () => current.uuid,
    serverBackupsQueryOptions: (uuid: string, page: number) => ({
        queryKey: ['backups', uuid, page],
        queryFn: () => fetchBackups(uuid, page),
        staleTime: 30_000,
    }),
}));

const COMPLETED = '2026-10-11T04:06:40Z';

beforeEach(() => {
    vi.useFakeTimers();
    fetchBackups.mockClear();
    current.uuid = 'server-uuid';
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

function backupsModel(completedAt: readonly (string | null)[], page = 1): BackupListModel {
    return {
        pagination: { page },
        backups: completedAt.map((value) => ({ completedAt: value })),
    } as unknown as BackupListModel;
}

function mount(...completedAt: readonly (string | null)[]) {
    const client = new QueryClient();
    client.setQueryData(['backups', 'server-uuid', 1], { data: [] });
    client.setQueryData(['backups', 'server-uuid', 3], { data: [] });

    return renderHook((model: BackupListModel) => useLiveBackups(model), {
        initialProps: backupsModel(completedAt),
        wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
}

const elapse = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('polling', () => {
    test('polls quickly while a backup is in progress', async () => {
        mount(null);
        await elapse(6_100);
        expect(fetchBackups).toHaveBeenCalledTimes(3);
    });

    test('one unfinished backup among finished ones is enough to poll every two seconds', async () => {
        mount(COMPLETED, null, COMPLETED);
        await elapse(1_900);
        expect(fetchBackups).not.toHaveBeenCalled();
        await elapse(200);
        expect(fetchBackups).toHaveBeenCalledTimes(1);
    });

    test('a finished list is only refreshed every thirty seconds', async () => {
        mount(COMPLETED);
        await elapse(29_900);
        expect(fetchBackups).not.toHaveBeenCalled();
        await elapse(200);
        expect(fetchBackups).toHaveBeenCalledTimes(1);
        await elapse(30_000);
        expect(fetchBackups).toHaveBeenCalledTimes(2);
    });

    test('slows down once the running backup has finished', async () => {
        const { rerender } = mount(null);
        await elapse(2_100);
        expect(fetchBackups).toHaveBeenCalledTimes(1);

        rerender(backupsModel([COMPLETED]));
        await elapse(20_000);
        expect(fetchBackups).toHaveBeenCalledTimes(1);
    });

    test('asks for the page of the list on screen', async () => {
        const { rerender } = mount(null);
        rerender(backupsModel([null], 3));
        await elapse(2_100);
        expect(fetchBackups.mock.calls).toEqual([['server-uuid', 3]]);
    });

    test('asks for nothing outside a server', async () => {
        current.uuid = undefined;
        mount(null);
        await elapse(60_000);
        expect(fetchBackups).not.toHaveBeenCalled();
    });

    test('stops when the page is left', async () => {
        const { unmount } = mount(null);
        unmount();
        await elapse(60_000);
        expect(fetchBackups).not.toHaveBeenCalled();
    });
});

describe('after requesting a backup', () => {
    test('the list is looked up at once and for a while, then the polling slows down', async () => {
        const { result } = mount(COMPLETED);
        await elapse(6_100);
        expect(fetchBackups).not.toHaveBeenCalled();

        act(() => result.current());
        await elapse(4_100);
        expect(fetchBackups.mock.calls.length).toBeGreaterThanOrEqual(3);

        await elapse(12_000);
        const settled = fetchBackups.mock.calls.length;
        await elapse(10_000);
        expect(fetchBackups).toHaveBeenCalledTimes(settled);
    });

    test('the first lookup does not wait for the next poll', async () => {
        const { result } = mount(COMPLETED);
        act(() => result.current());
        await elapse(100);
        expect(fetchBackups).toHaveBeenCalledTimes(1);
    });

    test('keeps polling quickly until the fifteen seconds are over', async () => {
        const { result } = mount(COMPLETED);
        act(() => result.current());
        await elapse(12_100);
        const before = fetchBackups.mock.calls.length;
        await elapse(2_000);
        expect(fetchBackups).toHaveBeenCalledTimes(before + 1);
    });

    test('a second backup starts the fifteen seconds again', async () => {
        const { result } = mount(COMPLETED);
        act(() => result.current());
        await elapse(10_000);
        act(() => result.current());
        await elapse(10_100);
        const before = fetchBackups.mock.calls.length;
        await elapse(2_000);
        expect(fetchBackups).toHaveBeenCalledTimes(before + 1);

        await elapse(5_000);
        const settled = fetchBackups.mock.calls.length;
        await elapse(10_000);
        expect(fetchBackups).toHaveBeenCalledTimes(settled);
    });
});
