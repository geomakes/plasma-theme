import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Translate, Translation } from '../i18n';

/*
 * Test-only view of the `account` area inside resources/lang/{en,es}/messages.php. `renderView`
 * mounts a view without the Panel's ExtensionMount, where `useExtensionTranslation` throws, so the
 * account specs mock `../i18n` with the `useT` from here. The dictionaries are parsed from the real
 * PHP arrays, so the tests read the same copy the Panel serves; `translate` mirrors the Panel's
 * LocaleController (`:name` → `{{name}}`) and i18next interpolation.
 */

export type AccountLocale = 'en' | 'es';

function unescapePhp(value: string): string {
    return value.replace(/\\([\\'])/g, '$1');
}

/** The source of the `'account' => [ ... ]` area: bracket-matched so nested strings cannot end it. */
function accountSection(source: string): string {
    const match = /'account'\s*=>\s*\[/.exec(source);
    if (match === null) return '';
    const open = source.indexOf('[', match.index);
    let depth = 0;
    let quote: string | null = null;
    let escaped = false;

    for (let index = open; index < source.length; index += 1) {
        const char = source[index];
        if (quote !== null) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === quote) quote = null;
            continue;
        }
        if (char === "'" || char === '"') {
            quote = char;
        } else if (char === '[') {
            depth += 1;
        } else if (char === ']') {
            depth -= 1;
            if (depth === 0) return source.slice(open + 1, index);
        }
    }

    return '';
}

function parseFlatPhp(source: string): Readonly<Record<string, string>> {
    const entries: Record<string, string> = {};
    const pattern = /'([a-z0-9_]+)'\s*=>\s*'((?:[^'\\]|\\.)*)'/g;

    for (let match = pattern.exec(source); match !== null; match = pattern.exec(source)) {
        const key = match[1];
        const value = match[2];
        if (key !== undefined && value !== undefined) entries[key] = unescapePhp(value);
    }

    return entries;
}

function loadDictionary(locale: AccountLocale): Readonly<Record<string, string>> {
    const file = resolve(process.cwd(), 'resources', 'lang', locale, 'messages.php');

    return parseFlatPhp(accountSection(readFileSync(file, 'utf8')));
}

const DICTIONARIES: Readonly<Record<AccountLocale, Readonly<Record<string, string>>>> = {
    en: loadDictionary('en'),
    es: loadDictionary('es'),
};

let currentLocale: AccountLocale = 'en';

export function setTestLocale(locale: AccountLocale): void {
    currentLocale = locale;
}

export function resetTestLocale(): void {
    currentLocale = 'en';
}

export function accountDictionary(locale: AccountLocale): Readonly<Record<string, string>> {
    return DICTIONARIES[locale];
}

function interpolate(template: string, values: Record<string, string | number> | undefined): string {
    if (values === undefined) return template;

    return template.replace(/:([a-z0-9_]+)/gi, (whole, name: string) => {
        const value = values[name];

        return value === undefined ? whole : String(value);
    });
}

export function translate(locale: AccountLocale, key: string, values?: Record<string, string | number>): string {
    const template = DICTIONARIES[locale][key];

    return template === undefined ? key : interpolate(template, values);
}

/** The `useT('account')` replacement for specs: synchronous, dictionary-backed. */
export function useTestT(_group: string): Translation {
    const locale = currentLocale;
    const t: Translate = (key, values) => translate(locale, key, values);

    return { t, locale, ready: true };
}
