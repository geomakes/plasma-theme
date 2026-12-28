import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { shellDictionary } from './testI18n';

const en = shellDictionary('en');
const es = shellDictionary('es');

const sourceFiles = readdirSync('src/shell').filter(
    (file) =>
        /\.(ts|tsx)$/.test(file) && !file.endsWith('.spec.ts') && !file.endsWith('.spec.tsx') && file !== 'testI18n.ts'
);

describe('shell translations', () => {
    test('en and es carry the same flat keys with non-empty values', () => {
        expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
        expect(Object.keys(en).length).toBeGreaterThan(50);
        expect(Object.values(en).every((value) => value.trim() !== '')).toBe(true);
        expect(Object.values(es).every((value) => value.trim() !== '')).toBe(true);
    });

    test('both locales use the same :placeholder names', () => {
        const placeholders = (value: string): string[] => (value.match(/:[a-z0-9_]+/g) ?? []).sort();

        for (const [key, value] of Object.entries(en)) {
            expect(placeholders(es[key] ?? ''), key).toEqual(placeholders(value));
        }
    });

    test('every t() key in the shell exists in both dictionaries', () => {
        for (const file of sourceFiles) {
            const source = readFileSync(join('src/shell', file), 'utf8');

            for (const match of source.matchAll(/\bt\('([a-z0-9_]+)'/g)) {
                const key = match[1];
                if (key === undefined) continue;
                expect(en[key], `${file}: ${key}`).toBeDefined();
                expect(es[key], `${file}: ${key}`).toBeDefined();
            }
        }
    });

    test('every shell translation key is used in the shell source', () => {
        const sources = sourceFiles.map((file) => readFileSync(join('src/shell', file), 'utf8')).join('\n');

        for (const key of Object.keys(en)) {
            expect(sources.includes(`'${key}'`), `unused shell translation: ${key}`).toBe(true);
        }
    });
});
