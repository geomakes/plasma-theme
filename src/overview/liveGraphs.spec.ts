import { describe, expect, test } from 'vitest';
import { LIVE_GRAPHS, graphsSetting, visibleGraphs } from './liveGraphs';

describe('visibleGraphs', () => {
    test.each(['', '   ', ',', ' , ,'])('an empty setting (%j) means every graph, in the design order', (setting) => {
        expect(visibleGraphs(setting)).toEqual(['cpu', 'memory', 'network']);
    });

    test('keeps the listed order instead of the design order', () => {
        expect(visibleGraphs('network,cpu')).toEqual(['network', 'cpu']);
    });

    test('reads entries whatever their case and spacing', () => {
        expect(visibleGraphs(' Memory , CPU ')).toEqual(['memory', 'cpu']);
    });

    test('draws a repeated graph once, where it is first listed', () => {
        expect(visibleGraphs('memory,cpu,memory')).toEqual(['memory', 'cpu']);
    });

    test('drops unknown names but keeps the known ones beside them', () => {
        expect(visibleGraphs('disk,network,cpus')).toEqual(['network']);
    });

    test.each(['none', 'disk'])('%s turns every graph off instead of falling back to all', (setting) => {
        expect(visibleGraphs(setting)).toEqual([]);
    });
});

describe('graphsSetting', () => {
    test('joins the graphs in the given order', () => {
        expect(graphsSetting(['network', 'cpu'])).toBe('network,cpu');
    });

    test('stores "none" when every graph is off, because an empty value means all of them', () => {
        expect(graphsSetting([])).toBe('none');
        expect(visibleGraphs(graphsSetting([]))).toEqual([]);
    });

    test('a stored selection reads back unchanged', () => {
        expect(visibleGraphs(graphsSetting(LIVE_GRAPHS))).toEqual([...LIVE_GRAPHS]);
        expect(visibleGraphs(graphsSetting(['memory']))).toEqual(['memory']);
    });
});
