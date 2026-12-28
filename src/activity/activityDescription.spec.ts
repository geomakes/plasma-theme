import { describe, expect, test } from 'vitest';
import { emphasizeActivityProperties, emphasizeActivityValue } from './activityDescription';

describe('activity description emphasis', () => {
    test('wraps interpolated strings and numbers in strong tags', () => {
        expect(emphasizeActivityProperties({ old: 'alex@old.test', new: 'alex@example.test' })).toEqual({
            old: '<strong>alex@old.test</strong>',
            new: '<strong>alex@example.test</strong>',
        });
        expect(emphasizeActivityValue(42)).toBe('<strong>42</strong>');
    });

    test('emphasises list items and nested object values', () => {
        expect(
            emphasizeActivityProperties({
                files: ['server.properties', 'world.zip'],
                target: { name: 'overworld' },
            })
        ).toEqual({
            files: ['<strong>server.properties</strong>', '<strong>world.zip</strong>'],
            target: { name: '<strong>overworld</strong>' },
        });
    });

    test('leaves booleans, null and plural counts unwrapped', () => {
        expect(emphasizeActivityProperties({ force: true, dryRun: false })).toEqual({
            force: true,
            dryRun: false,
        });
        expect(emphasizeActivityValue(null)).toBeNull();
        expect(emphasizeActivityValue({ total_count: 7, count: 5, label: 'x' })).toEqual({
            total_count: 7,
            count: 5,
            label: '<strong>x</strong>',
        });
    });
});
