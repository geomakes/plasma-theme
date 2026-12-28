import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { THEME_LOCALES, applyStoredLocale, readStoredLocale, storeLocale } from './locale';

/*
 * The theme's language switcher store: the only writer of `<html lang>` besides the server.
 * These tests pin the validation boundary (the stored value is user-controlled localStorage)
 * and both failure modes of a blocked storage.
 */

const STORAGE_KEY = 'plasma-locale';

beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = 'en';
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('THEME_LOCALES', () => {
    test('offers English and Español with distinct two-letter codes', () => {
        expect(THEME_LOCALES.map((locale) => locale.code)).toEqual(['en', 'es']);
        expect(THEME_LOCALES.map((locale) => locale.label)).toEqual(['English', 'Español']);
        expect(new Set(THEME_LOCALES.map((locale) => locale.short)).size).toBe(THEME_LOCALES.length);
    });
});

describe('readStoredLocale', () => {
    test('returns null when nothing was stored', () => {
        expect(readStoredLocale()).toBeNull();
    });

    test('returns a stored two-letter lowercase code', () => {
        window.localStorage.setItem(STORAGE_KEY, 'es');
        expect(readStoredLocale()).toBe('es');
    });

    test.each(['EN', 'eng', 'e', 'en-US', 'es_ES', ' english', 'e1', ''])(
        'refuses the malformed stored value %j',
        (stored) => {
            window.localStorage.setItem(STORAGE_KEY, stored);
            expect(readStoredLocale()).toBeNull();
        }
    );

    test('returns null when localStorage raises (blocked storage)', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new DOMException('denied', 'SecurityError');
        });
        expect(readStoredLocale()).toBeNull();
    });
});

describe('storeLocale', () => {
    test('writes the choice to storage and to <html lang>', () => {
        storeLocale('es');

        expect(window.localStorage.getItem(STORAGE_KEY)).toBe('es');
        expect(document.documentElement.lang).toBe('es');
    });

    test('still applies the locale when storage is blocked', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('full', 'QuotaExceededError');
        });

        expect(() => storeLocale('es')).not.toThrow();
        expect(document.documentElement.lang).toBe('es');
    });
});

describe('applyStoredLocale', () => {
    test('applies a stored locale over the server-rendered lang', () => {
        window.localStorage.setItem(STORAGE_KEY, 'es');
        applyStoredLocale();
        expect(document.documentElement.lang).toBe('es');
    });

    test('leaves the document untouched when nothing valid is stored', () => {
        window.localStorage.setItem(STORAGE_KEY, 'not-a-locale');
        applyStoredLocale();
        expect(document.documentElement.lang).toBe('en');
    });

    test('does not write the attribute when the server already rendered the stored locale', () => {
        window.localStorage.setItem(STORAGE_KEY, 'en');
        const setter = vi.spyOn(document.documentElement, 'lang', 'set');
        applyStoredLocale();
        expect(setter).not.toHaveBeenCalled();
    });

    test('does not throw when storage is blocked', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new DOMException('denied', 'SecurityError');
        });

        expect(() => applyStoredLocale()).not.toThrow();
        expect(document.documentElement.lang).toBe('en');
    });
});
