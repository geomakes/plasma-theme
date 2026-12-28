import { useEffect, useSyncExternalStore } from 'react';
import type { ServerStatMetric } from '@pterodactyl/sdk/theme';

/*
 * Memory usage published by the mounted `server.stats` views, read by the RAM upgrade alert.
 * The alert has no data prop of its own: it only shows while a stats view is on the page and
 * the server is not offline.
 */

export interface RamUsage {
    readonly value: number;
    readonly limit: number;
}

let usage: RamUsage | null = null;
let holders = 0;
const listeners = new Set<() => void>();

function publish(next: RamUsage | null): void {
    if (next === null ? usage === null : usage !== null && usage.value === next.value && usage.limit === next.limit)
        return;
    usage = next;
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

function getUsage(): RamUsage | null {
    return usage;
}

/** Publishes the memory metric while mounted; the last unmounted stats holder clears it. */
export function usePublishRamUsage(metric: ServerStatMetric | null): void {
    const value = metric === null || metric.limit <= 0 ? 0 : metric.value;
    const limit = metric === null || metric.limit <= 0 ? 0 : metric.limit;

    useEffect(() => {
        holders += 1;

        return () => {
            holders -= 1;
            if (holders === 0) publish(null);
        };
    }, []);

    useEffect(() => {
        publish(limit > 0 ? { value, limit } : null);
    }, [value, limit]);
}

/** The memory usage of the server whose stats view is mounted, or null. */
export function useRamUsage(): RamUsage | null {
    return useSyncExternalStore(subscribe, getUsage, getUsage);
}
