import { useEffect, useState } from 'react';

export type Translate = (key: string, values?: Record<string, string | number>) => string;

export interface Translation {
    readonly t: Translate;
    readonly locale: string;
    /** False while the namespace is still loading; `t` returns the key until then. */
    readonly ready: boolean;
}

/*
 * Theme translations.
 *
 * Every string lives in ONE extension group, `resources/lang/<locale>/messages.php`, nested by area
 * (`['shell' => [...], 'login' => [...], ...]`). `useT('shell')` looks up `shell.<key>`.
 *
 * Why we do not use the SDK's `useExtensionTranslation('messages')` hook (i18next): the Panel's
 * locale endpoint (`GET /locales/locale.json`) validates the locale with `^[a-z][a-z]$`
 * (`LocaleRequest.php:18`). For any language other than the fallback, i18next requests
 * `locale=es+en` (its fallback batching), which the Panel answers with 422 "The locale format is
 * invalid." — measured 2026-12-19 in Panel v2.0.0: the core `translation` namespace fails exactly
 * the same way, so it is a Panel defect, not a theme one. To keep the theme usable in every
 * language regardless, this module reads the same endpoint with a single locale (`locale=es`) and
 * interpolates `{{name}}` placeholders itself (the shape the Panel's LocaleController emits).
 *
 * The locale is the one the Panel puts on <html lang>. Changing it reloads the page (the Panel's
 * language lives on the user), and a MutationObserver also picks up an in-page change.
 */

type Messages = Readonly<Record<string, unknown>>;

const NAMESPACE = 'ext-plasma-theme::messages';
const cache = new Map<string, Messages>();
const pending = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let observed = false;

function currentLocale(): string {
    if (typeof document === 'undefined') return 'en';
    const lang = document.documentElement.lang;
    return /^[a-z]{2}$/.test(lang) ? lang : 'en';
}

function announce(): void {
    for (const listener of listeners) listener();
}

function watchLocale(): void {
    if (observed || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    observed = true;
    new MutationObserver(announce).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
}

function load(locale: string): Promise<void> {
    const existing = pending.get(locale);
    if (existing !== undefined) return existing;

    const task = fetch(
        `/locales/locale.json?locale=${encodeURIComponent(locale)}&namespace=${encodeURIComponent(NAMESPACE)}`,
        {
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
        }
    )
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
        .then((body: unknown) => {
            const bucket = child(child(body, locale), NAMESPACE);
            cache.set(locale, isRecord(bucket) ? bucket : {});
        })
        .catch(() => {
            // A failed locale read falls back to the fallback language below; retry possible later.
            if (!cache.has(locale)) cache.set(locale, {});
        })
        .then(() => {
            pending.delete(locale);
            announce();
        });

    pending.set(locale, task);
    return task;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function child(node: unknown, key: string): unknown {
    return isRecord(node) ? node[key] : undefined;
}

function lookup(messages: Messages, key: string): string | undefined {
    let node: unknown = messages;
    for (const part of key.split('.')) node = child(node, part);

    return typeof node === 'string' ? node : undefined;
}

/** Replaces the Panel's `{{name}}` placeholders with the values; missing values stay as-is. */
export function interpolate(template: string, values?: Record<string, string | number>): string {
    if (values === undefined) return template;
    return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, name: string) => {
        const value = values[name];
        return value === undefined ? match : String(value);
    });
}

function translate(messages: Messages, group: string, key: string, values?: Record<string, string | number>): string {
    const full = `${group}.${key}`;
    const value = lookup(messages, full);
    if (value !== undefined) return interpolate(value, values);

    // Fallback language: English, fetched once if the locale's copy is missing it.
    const english = cache.get('en');
    const fallback = english === undefined ? undefined : lookup(english, full);
    if (fallback !== undefined) return interpolate(fallback, values);

    return full;
}

export function useT(group: string): Translation {
    const [locale, setLocale] = useState<string>(currentLocale);
    const [, setTick] = useState(0);

    useEffect(() => {
        watchLocale();
        const listener = () => {
            setLocale(currentLocale());
            setTick((tick) => tick + 1);
        };
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    }, []);

    useEffect(() => {
        if (!cache.has(locale)) void load(locale);
        if (locale !== 'en' && !cache.has('en')) void load('en');
    }, [locale]);

    const messages = cache.get(locale);
    const ready = messages !== undefined;

    return {
        t: (key, values) => (messages === undefined ? `${group}.${key}` : translate(messages, group, key, values)),
        locale,
        ready,
    };
}

/** A BCP 47 tag for `Intl` formatting from the i18next locale ("es", "en"). */
export function intlLocale(locale: string): string {
    return locale === '' ? 'en' : locale;
}
