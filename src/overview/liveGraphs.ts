/** The graphs of the console's Live usage card, in the design's order. */
export const LIVE_GRAPHS = ['cpu', 'memory', 'network'] as const;
export type LiveGraph = (typeof LIVE_GRAPHS)[number];

/** Stored when every graph is off: an empty value has always meant "all of them". */
const NO_GRAPHS = 'none';

function isLiveGraph(value: string): value is LiveGraph {
    return LIVE_GRAPHS.some((graph) => graph === value);
}

/** The graphs `live_usage_graphs` turns on, in the order it lists them. */
export function visibleGraphs(setting: string): readonly LiveGraph[] {
    const listed = setting
        .split(',')
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => entry !== '');

    return listed.length === 0 ? LIVE_GRAPHS : [...new Set(listed.filter(isLiveGraph))];
}

/** The setting value for these graphs. */
export function graphsSetting(graphs: readonly string[]): string {
    return graphs.length === 0 ? NO_GRAPHS : graphs.join(',');
}
