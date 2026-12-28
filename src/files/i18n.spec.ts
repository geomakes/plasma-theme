import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { filesDictionary } from './testI18n';

const en = filesDictionary('en');
const es = filesDictionary('es');

const sourceFiles = readdirSync('src/files').filter(
    (file) =>
        /\.(ts|tsx)$/.test(file) && !file.endsWith('.spec.ts') && !file.endsWith('.spec.tsx') && file !== 'testI18n.ts'
);

describe('files translations', () => {
    test('en and es carry the same flat keys with non-empty values', () => {
        expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
        expect(Object.keys(en).length).toBeGreaterThan(100);
        expect(Object.values(en).every((value) => value.trim() !== '')).toBe(true);
        expect(Object.values(es).every((value) => value.trim() !== '')).toBe(true);
    });

    test('both locales use the same :placeholder names', () => {
        const placeholders = (value: string): string[] => (value.match(/:[a-z0-9_]+/gi) ?? []).sort();

        for (const [key, value] of Object.entries(en)) {
            expect(placeholders(es[key] ?? ''), key).toEqual(placeholders(value));
        }
    });

    test('every t() key in the files sources exists in both dictionaries', () => {
        for (const file of sourceFiles) {
            const source = readFileSync(join('src/files', file), 'utf8');

            for (const match of source.matchAll(/\bt\('([a-z0-9_]+)'/g)) {
                const key = match[1];
                if (key === undefined) continue;
                expect(en[key], `${file}: ${key}`).toBeDefined();
                expect(es[key], `${file}: ${key}`).toBeDefined();
            }
        }
    });

    test('every files translation key is used in the files sources', () => {
        const sources = sourceFiles.map((file) => readFileSync(join('src/files', file), 'utf8')).join('\n');

        for (const key of Object.keys(en)) {
            expect(sources.includes(`'${key}'`), `unused files translation: ${key}`).toBe(true);
        }
    });

    test('the merged messages.php carries the files group the Panel serves', () => {
        for (const locale of ['en', 'es'] as const) {
            const messages = readFileSync(join('resources', 'lang', locale, 'messages.php'), 'utf8');
            expect(messages).toContain("'files' => [");
            expect(filesDictionary(locale).move_action).toBeDefined();
        }
    });
});
