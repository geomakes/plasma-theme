import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Translate, Translation } from '../i18n';

/*
 * Test-only view of the `shell` area inside resources/lang/{en,es}/messages.php. `renderView`
 * mounts a theme layer without the Panel's ExtensionMount (where `useExtensionTranslation`
 * throws), so the shell specs mock `../i18n` with `useT` from here. The dictionaries are parsed
 * from the real PHP array, so the tests read the same copy the Panel serves; `translate` mirrors
 * i18next's `:name` interpolation.
 */

export type ShellLocale = 'en' | 'es';

function unescapePhp(value: string): string {
    return value.replace(/\\([\\'])/g, '$1');
}

/** The source of the `'shell' => [ ... ]` area: bracket-matched so nested strings cannot end it. */
function shellSection(source: string): string {
    const marker = `'shell' => [`;
    const start = source.indexOf(marker);
    if (start < 0) throw new Error('No shell group in the extension messages');

    let depth = 0;
    let quote: string | null = null;
    let escaped = false;

    for (let index = start + marker.length - 1; index < source.length; index += 1) {
        const char = source[index];
        if (quote !== null) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === quote) quote = null;
            continue;
        }
        if (char === "'" || char === '"') quote = char;
        else if (char === '[') depth += 1;
        else if (char === ']') {
            depth -= 1;
            if (depth === 0) return source.slice(start + marker.length, index);
        }
    }

    throw new Error('Unterminated shell group in the extension messages');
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

function loadDictionary(locale: ShellLocale): Readonly<Record<string, string>> {
    const file = resolve(process.cwd(), 'resources', 'lang', locale, 'messages.php');

    return parseFlatPhp(shellSection(readFileSync(file, 'utf8')));
}

const DICTIONARIES: Readonly<Record<ShellLocale, Readonly<Record<string, string>>>> = {
    en: loadDictionary('en'),
    es: loadDictionary('es'),
};

let currentLocale: ShellLocale = 'en';

export function setTestLocale(locale: ShellLocale): void {
    currentLocale = locale;
}

export function resetTestLocale(): void {
    currentLocale = 'en';
}

export function shellDictionary(locale: ShellLocale): Readonly<Record<string, string>> {
    return DICTIONARIES[locale];
}

function interpolate(template: string, values: Record<string, string | number> | undefined): string {
    if (values === undefined) return template;

    return template.replace(/:([a-z0-9_]+)/gi, (whole, name: string) => {
        const value = values[name];

        return value === undefined ? whole : String(value);
    });
}

export function translate(locale: ShellLocale, key: string, values?: Record<string, string | number>): string {
    const template = DICTIONARIES[locale][key];

    return template === undefined ? key : interpolate(template, values);
}

/** The `useT('shell')` replacement for specs: synchronous, dictionary-backed. */
export function useTestT(_group: string): Translation {
    const locale = currentLocale;
    const t: Translate = (key, values) => translate(locale, key, values);

    return { t, locale, ready: true };
}
