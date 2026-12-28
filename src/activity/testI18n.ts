import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Translate, Translation } from '../i18n';

/*
 * Test-only view of the six server-area translation groups used by these specs (databases,
 * backups, users, schedules, network, activity) in resources/lang/{en,es}/messages.php.
 * `renderView` mounts a view without the Panel's ExtensionMount, where
 * `useExtensionTranslation` throws, so the specs mock `../i18n` with `useT` from here. The
 * dictionaries come from the real PHP array the Panel serves; `translate` mirrors i18next's
 * `:name` interpolation.
 */

export type TestLocale = 'en' | 'es';

type Dictionary = Readonly<Record<string, string>>;
type Dictionaries = Readonly<Record<TestLocale, Readonly<Record<string, Dictionary>>>>;

export const TEST_GROUPS = ['databases', 'backups', 'users', 'schedules', 'network', 'activity'] as const;

function unescapePhp(value: string): string {
    return value.replace(/\\([\\'])/g, '$1');
}

/** The `[...]` body of one top-level group, respecting quoted strings and nested arrays. */
function groupBody(source: string, group: string): string {
    const marker = `'${group}' => [`;
    const markerStart = source.indexOf(marker);
    if (markerStart < 0) throw new Error(`No ${group} group in the messages`);

    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = markerStart + marker.length - 1; index < source.length; index += 1) {
        const char = source[index];
        if (inString) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === "'") inString = false;
            continue;
        }
        if (char === "'") inString = true;
        else if (char === '[') depth += 1;
        else if (char === ']') {
            depth -= 1;
            if (depth === 0) return source.slice(markerStart + marker.length, index);
        }
    }

    throw new Error(`Unterminated ${group} group in the messages`);
}

function parseFlatPhp(source: string): Dictionary {
    const entries: Record<string, string> = {};
    const pattern = /'([a-z0-9_]+)'\s*=>\s*(?:\r?\n\s*)?'((?:[^'\\]|\\.)*)'/g;

    for (let match = pattern.exec(source); match !== null; match = pattern.exec(source)) {
        const key = match[1];
        const value = match[2];
        if (key !== undefined && value !== undefined) entries[key] = unescapePhp(value);
    }

    return entries;
}

function loadDictionaries(locale: TestLocale): Readonly<Record<string, Dictionary>> {
    const source = readFileSync(resolve(process.cwd(), 'resources', 'lang', locale, 'messages.php'), 'utf8');

    return Object.fromEntries(TEST_GROUPS.map((group) => [group, parseFlatPhp(groupBody(source, group))]));
}

const DICTIONARIES: Dictionaries = {
    en: loadDictionaries('en'),
    es: loadDictionaries('es'),
};

let currentLocale: TestLocale = 'en';

export function setTestLocale(locale: TestLocale): void {
    currentLocale = locale;
}

export function resetTestLocale(): void {
    currentLocale = 'en';
}

/** The merged `activity` dictionary the Panel serves for a locale. */
export function activityDictionary(locale: TestLocale): Dictionary {
    return DICTIONARIES[locale]['activity'] ?? {};
}

function interpolate(template: string, values: Record<string, string | number> | undefined): string {
    if (values === undefined) return template;

    return template.replace(/:([a-z0-9_]+)/gi, (whole, name: string) => {
        const value = values[name];

        return value === undefined ? whole : String(value);
    });
}

export function translate(
    locale: TestLocale,
    group: string,
    key: string,
    values?: Record<string, string | number>
): string {
    const template = DICTIONARIES[locale][group]?.[key];

    return template === undefined ? key : interpolate(template, values);
}

/** The `useT(group)` replacement for specs: synchronous, dictionary-backed. */
export function useTestT(group: string): Translation {
    const locale = currentLocale;
    const t: Translate = (key, values) => translate(locale, group, key, values);

    return { t, locale, ready: true };
}
