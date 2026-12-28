import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { dashboardDictionary } from './testI18n';

const en = dashboardDictionary('en');
const es = dashboardDictionary('es');

const sourceFiles = readdirSync('src/dashboard').filter(
    (file) =>
        /\.(ts|tsx)$/.test(file) && !file.endsWith('.spec.ts') && !file.endsWith('.spec.tsx') && file !== 'testI18n.ts'
);
const sources = sourceFiles.map((file) => readFileSync(join('src/dashboard', file), 'utf8')).join('\n');

describe('dashboard translations', () => {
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

    test('every dashboard translation key is referenced by the dashboard sources', () => {
        for (const key of Object.keys(en)) {
            expect(sources.includes(`'${key}'`), `unused dashboard translation: ${key}`).toBe(true);
        }
    });

    test('the folder controls use the redesigned copy in both locales', () => {
        expect(en.collapse_all).toBe('Collapse all');
        expect(en.expand_all).toBe('Expand all');
        expect(en.folder_hidden).toBe('Hidden');
        expect(es.collapse_all).toBe('Contraer todo');
        expect(es.expand_all).toBe('Expandir todo');
        expect(es.folder_hidden).toBe('Oculto');
    });

    test('the merged messages.php carries the dashboard group the Panel serves', () => {
        for (const locale of ['en', 'es'] as const) {
            const messages = readFileSync(join('resources', 'lang', locale, 'messages.php'), 'utf8');
            expect(messages).toContain("'dashboard' => [");
            expect(messages).toContain("'collapse_all' =>");
            expect(messages).toContain("'expand_all' =>");
            expect(messages).toContain("'folder_hidden' =>");
            expect(dashboardDictionary(locale).folder_actions).toBeDefined();
        }
    });
});
