import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { activityDictionary } from './testI18n';

const en = activityDictionary('en');
const es = activityDictionary('es');

/** Existing key the activity view no longer renders a literal call for; kept for older locales. */
const LEGACY_KEYS = new Set(['load_error']);

const sourceFiles = readdirSync('src/activity').filter(
    (file) =>
        /\.(ts|tsx)$/.test(file) && !file.endsWith('.spec.ts') && !file.endsWith('.spec.tsx') && file !== 'testI18n.ts'
);

describe('activity translations', () => {
    test('en and es carry the same flat keys with non-empty values', () => {
        expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
        expect(Object.keys(en).length).toBeGreaterThan(20);
        expect(Object.values(en).every((value) => value.trim() !== '')).toBe(true);
        expect(Object.values(es).every((value) => value.trim() !== '')).toBe(true);
    });

    test('both locales use the same :placeholder names', () => {
        const placeholders = (value: string): string[] => (value.match(/:[a-z0-9_]+/gi) ?? []).sort();

        for (const [key, value] of Object.entries(en)) {
            expect(placeholders(es[key] ?? ''), key).toEqual(placeholders(value));
        }
    });

    test('every t() key in the activity sources exists in both dictionaries', () => {
        for (const file of sourceFiles) {
            const source = readFileSync(join('src/activity', file), 'utf8');

            for (const match of source.matchAll(/\bt\('([a-z0-9_]+)'/g)) {
                const key = match[1];
                if (key === undefined) continue;
                expect(en[key], `${file}: ${key}`).toBeDefined();
                expect(es[key], `${file}: ${key}`).toBeDefined();
            }
        }
    });

    test('every activity translation key is used in the activity sources', () => {
        const sources = sourceFiles.map((file) => readFileSync(join('src/activity', file), 'utf8')).join('\n');

        for (const key of Object.keys(en)) {
            if (LEGACY_KEYS.has(key)) continue;
            expect(sources.includes(`'${key}'`), `unused activity translation: ${key}`).toBe(true);
        }
    });

    test('the merged messages.php carries the activity group the Panel serves', () => {
        for (const locale of ['en', 'es'] as const) {
            const messages = readFileSync(join('resources', 'lang', locale, 'messages.php'), 'utf8');
            expect(messages).toContain("'activity' => [");
            expect(activityDictionary(locale).metadata_title).toBeDefined();
        }
    });
});
