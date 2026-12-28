import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { searchDictionary } from './testI18n';

const en = searchDictionary('en');
const es = searchDictionary('es');

const sourceFiles = readdirSync('src/search').filter(
    (file) =>
        /\.(ts|tsx)$/.test(file) && !file.endsWith('.spec.ts') && !file.endsWith('.spec.tsx') && file !== 'testI18n.ts'
);
const sources = sourceFiles.map((file) => readFileSync(join('src/search', file), 'utf8')).join('\n');

describe('search translations', () => {
    test('en and es carry the same flat keys with non-empty values', () => {
        expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
        expect(Object.keys(en).length).toBeGreaterThan(10);
        expect(Object.values(en).every((value) => value.trim() !== '')).toBe(true);
        expect(Object.values(es).every((value) => value.trim() !== '')).toBe(true);
    });

    test('both locales use the same :placeholder names', () => {
        const placeholders = (value: string): string[] => (value.match(/:([a-z0-9_]+)/gi) ?? []).sort();

        for (const [key, value] of Object.entries(en)) {
            expect(placeholders(es[key] ?? ''), key).toEqual(placeholders(value));
        }
    });

    test('every search translation key is referenced by the search sources', () => {
        for (const key of Object.keys(en)) {
            expect(sources.includes(`'${key}'`), `unused search translation: ${key}`).toBe(true);
        }
    });

    test('keeps the Stitch copy', () => {
        expect(en.title).toBe('Search servers');
        expect(en.term_label).toBe('Search term');
        expect(en.placeholder).toBe('Search by name, UUID, or allocation (e.g. 27015)...');
        expect(en.help).toBe('Enter a server name, UUID, or IP:port allocation to filter your instances.');
        expect(en.empty_title).toBe('No matching servers');
        expect(en.empty_description).toBe('Try another server name, UUID prefix, or port number.');
        expect(en.navigate).toBe('Navigate');
        expect(en.open_console).toBe('Open console');
        expect(en.close_hint).toBe('Close');
        expect(es.title).toBe('Buscar servidores');
        expect(es.empty_title).toBe('No hay servidores coincidentes');
    });

    test('the merged messages.php carries the search group the Panel serves', () => {
        for (const locale of ['en', 'es'] as const) {
            const messages = readFileSync(join('resources', 'lang', locale, 'messages.php'), 'utf8');
            expect(messages).toContain("'search' => [");
            expect(messages).toContain("'empty_title' =>");
            expect(messages).toContain("'help' =>");
            expect(searchDictionary(locale).empty_description).toBeDefined();
        }
    });
});
