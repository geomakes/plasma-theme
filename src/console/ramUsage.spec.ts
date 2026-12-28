import { afterEach, expect, test } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import type { ServerStatMetric } from '@pterodactyl/sdk/theme';
import { usePublishRamUsage, useRamUsage } from './ramUsage';

afterEach(cleanup);

const metric = (value: number, limit: number): ServerStatMetric => ({ value, limit, alarm: null });

function publisher(initial: ServerStatMetric | null) {
    return renderHook(({ memory }: { memory: ServerStatMetric | null }) => usePublishRamUsage(memory), {
        initialProps: { memory: initial },
    });
}

test('readers follow the published memory and an offline or unlimited server clears it', () => {
    const reader = renderHook(() => useRamUsage());
    expect(reader.result.current).toBeNull();

    const stats = publisher(metric(50, 100));
    expect(reader.result.current).toEqual({ value: 50, limit: 100 });
    stats.rerender({ memory: metric(60, 100) });
    expect(reader.result.current).toEqual({ value: 60, limit: 100 });
    stats.rerender({ memory: metric(60, 200) });
    expect(reader.result.current).toEqual({ value: 60, limit: 200 });

    stats.rerender({ memory: metric(60, 0) });
    expect(reader.result.current).toBeNull();
    stats.rerender({ memory: metric(70, 100) });
    stats.rerender({ memory: null });
    expect(reader.result.current).toBeNull();
});

test('the reading stays while another stats view is mounted and goes with the last one', () => {
    const reader = renderHook(() => useRamUsage());
    const first = publisher(metric(50, 100));
    const second = publisher(metric(50, 100));

    first.unmount();
    expect(reader.result.current).toEqual({ value: 50, limit: 100 });
    second.unmount();
    expect(reader.result.current).toBeNull();
});
