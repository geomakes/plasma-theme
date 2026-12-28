import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Translate, Translation } from '../i18n';

/*
 * Test-only view of the `files`, `startup` and `settings` groups in resources/lang/{en,es}/messages.php.
 * `renderView` mounts a view without the Panel's ExtensionMount, where `useExtensionTranslation`
 * throws, so the specs mock `../i18n` with `useT` from here. The dictionaries are parsed from the
 * real PHP array, so the tests read the same copy the Panel serves. `translate` mirrors i18next's
 * `:name` interpolation; the group prefix the real `useT` adds is applied by the mock.
 */

const TEST_GROUPS = ['files', 'startup', 'settings', 'login', 'shell'] as const;
export type TestGroup = (typeof TEST_GROUPS)[number];

function isTestGroup(value: string): value is TestGroup {
    return TEST_GROUPS.some((group) => group === value);
}
export type TestLocale = 'en' | 'es';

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

function parseFlatPhp(source: string): Readonly<Record<string, string>> {
    const entries: Record<string, string> = {};
    const pattern = /'([a-z0-9_]+)'\s*=>\s*(?:\r?\n\s*)?'((?:[^'\\]|\\.)*)'/g;

    for (let match = pattern.exec(source); match !== null; match = pattern.exec(source)) {
        const key = match[1];
        const value = match[2];
        if (key !== undefined && value !== undefined) entries[key] = unescapePhp(value);
    }

    return entries;
}

const cache = new Map<string, Readonly<Record<string, string>>>();

function dictionary(locale: TestLocale, group: TestGroup): Readonly<Record<string, string>> {
    const key = `${locale}:${group}`;
    const cached = cache.get(key);
    if (cached !== undefined) return cached;

    const file = resolve(process.cwd(), 'resources', 'lang', locale, 'messages.php');
    const entries = parseFlatPhp(groupBody(readFileSync(file, 'utf8'), group));
    cache.set(key, entries);

    return entries;
}

let currentLocale: TestLocale = 'en';
let currentGroup: TestGroup = 'files';

export function setTestLocale(locale: TestLocale): void {
    currentLocale = locale;
}

export function resetTestLocale(): void {
    currentLocale = 'en';
}

/** The merged `files` dictionary the Panel serves for a locale. */
export function filesDictionary(locale: TestLocale): Readonly<Record<string, string>> {
    return dictionary(locale, 'files');
}

function interpolate(template: string, values: Record<string, string | number> | undefined): string {
    if (values === undefined) return template;

    return template.replace(/:([a-z0-9_]+)/gi, (whole, name: string) => {
        const value = values[name];

        return value === undefined ? whole : String(value);
    });
}

/** The `intlLocale` export of `../i18n`, mirrored so mocked modules keep the real signature. */
export function intlLocale(locale: string): string {
    return locale === '' ? 'en' : locale;
}

/** The `useT(group)` replacement for specs: synchronous, dictionary-backed, one group at a time. */
export function useTestT(group: string): Translation {
    if (!isTestGroup(group)) throw new Error(`Unknown translation group: ${group}`);
    currentGroup = group;
    const locale = currentLocale;
    const t: Translate = (key, values) => {
        const template = dictionary(locale, currentGroup)[key];

        return template === undefined ? `${currentGroup}.${key}` : interpolate(template, values);
    };

    return { t, locale, ready: true };
}
