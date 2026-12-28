import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
    test('keeps a type scale step beside a text colour, in either order', () => {
        expect(cn('font-label text-label-sm', 'text-light-success dark:text-dark-success')).toBe(
            'font-label text-label-sm text-light-success dark:text-dark-success'
        );
        expect(cn('text-light-success', 'text-label-sm')).toBe('text-light-success text-label-sm');
    });

    test('the last size and the last colour win', () => {
        expect(cn('text-label-sm text-light-error', 'text-body-md text-light-success')).toBe(
            'text-body-md text-light-success'
        );
        expect(cn('text-sm', 'text-label-md')).toBe('text-label-md');
    });

    test('variants are merged separately', () => {
        expect(cn('text-label-md text-light-error', 'lg:text-body-sm data-[status=active]:text-label-lg')).toBe(
            'text-label-md text-light-error lg:text-body-sm data-[status=active]:text-label-lg'
        );
    });

    test('keeps the merge of the SDK for everything else and skips empty values', () => {
        expect(cn('p-1 flex', false, null, undefined, 'p-2')).toBe('flex p-2');
    });

    test('knows every step of the type scale declared in tokens.css', () => {
        const tokens = readFileSync('src/styles/tokens.css', 'utf8');
        const steps = [...tokens.matchAll(/--text-([a-z]+-[a-z]+):/g)].map((match) => match[1]);

        expect(steps).toHaveLength(11);
        for (const step of steps) expect(cn(`text-${step}`, 'text-red-500')).toBe(`text-${step} text-red-500`);
    });
});
