import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Translate, Translation } from '../i18n';

/*
 * Test-only view of the `dashboard` group in resources/lang/{en,es}/messages.php. `renderView`
 * mounts a view without the Panel's ExtensionMount, where `useExtensionTranslation` throws, so
 * the dashboard specs mock `../i18n` with `useT` from here. The dictionaries are parsed from the
 * real PHP array, so the tests read the same copy the Panel serves. `translate` mirrors i18next's
 * `:name` interpolation; the group prefix the real `useT` adds is already applied by the mock.
 */

export type DashboardLocale = 'en' | 'es';

function unescapePhp(value: string): string {
    return value.replace(/\\([\\'])/g, '$1');
}

/** The `[...]` body of one top-level group, respecting quoted strings and nested arrays. */
function groupBody(source: string, group: string): string {
    const marker = `'${group}' => [`;
    const markerStart = source.indexOf(marker);
    if (markerStart < 0) throw new Error(`No ${group} group in the dashboard messages`);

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

    throw new Error(`Unterminated ${group} group in the dashboard messages`);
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

function loadDictionary(locale: DashboardLocale): Readonly<Record<string, string>> {
    const file = resolve(process.cwd(), 'resources', 'lang', locale, 'messages.php');
    const source = readFileSync(file, 'utf8');

    return parseFlatPhp(groupBody(source, 'dashboard'));
}

const DICTIONARIES: Readonly<Record<DashboardLocale, Readonly<Record<string, string>>>> = {
    en: loadDictionary('en'),
    es: loadDictionary('es'),
};

let currentLocale: DashboardLocale = 'en';

export function setTestLocale(locale: DashboardLocale): void {
    currentLocale = locale;
}

export function resetTestLocale(): void {
    currentLocale = 'en';
}

export function dashboardDictionary(locale: DashboardLocale): Readonly<Record<string, string>> {
    return DICTIONARIES[locale];
}

function interpolate(template: string, values: Record<string, string | number> | undefined): string {
    if (values === undefined) return template;

    return template.replace(/:([a-z0-9_]+)/gi, (whole, name: string) => {
        const value = values[name];

        return value === undefined ? whole : String(value);
    });
}

export function translate(locale: DashboardLocale, key: string, values?: Record<string, string | number>): string {
    const template = DICTIONARIES[locale][key];

    return template === undefined ? key : interpolate(template, values);
}

/** The `useT('dashboard')` replacement for specs: synchronous, dictionary-backed. */
export function useTestT(_group: string): Translation {
    const locale = currentLocale;
    const t: Translate = (key, values) => translate(locale, key, values);

    return { t, locale, ready: true };
}
