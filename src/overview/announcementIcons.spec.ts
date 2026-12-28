import { describe, expect, test } from 'vitest';
import { CircleCheck, CircleX, Info, Lightbulb, Megaphone, TriangleAlert } from 'lucide-react';
import { announcementIcon, announcementType } from './announcementIcons';

test('an unknown type reads as info', () => {
    expect(['success', 'warning', 'error', 'info', 'neon', ''].map(announcementType)).toEqual([
        'success',
        'warning',
        'error',
        'info',
        'info',
        'info',
    ]);
});

describe('announcementIcon', () => {
    test('the chosen icon wins over the type, whatever its case and spacing', () => {
        expect(announcementIcon('bullhorn', 'error')).toBe(Megaphone);
        expect(announcementIcon(' LightBulb ', 'error')).toBe(Lightbulb);
    });

    test.each([
        ['success', CircleCheck],
        ['warning', TriangleAlert],
        ['error', CircleX],
        ['info', Info],
        ['neon', Info],
    ])('without a known icon, type %s has its own glyph', (type, glyph) => {
        expect(announcementIcon(null, type)).toBe(glyph);
        expect(announcementIcon('rocket', type)).toBe(glyph);
    });

    test('a name every object has, which the panel accepts, is not an icon', () => {
        expect(announcementIcon('constructor', 'warning')).toBe(TriangleAlert);
    });
});
