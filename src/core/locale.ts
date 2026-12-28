/**
 * The theme's optional user language switcher (`language_switcher`). The Panel v2 has no client
 * side language switch: the locale comes from the user record and the server renders `<html lang>`.
 * The theme's i18n module reads that attribute (and watches it), so the switcher stores the chosen
 * locale in localStorage and writes it to `<html lang>`; the theme strings follow at once and the
 * choice survives a reload.
 */
export const THEME_LOCALES = [
    { code: 'en', label: 'English', short: 'EN' },
    { code: 'es', label: 'Español', short: 'ES' },
] as const;

const STORAGE_KEY = 'plasma-locale';

export function readStoredLocale(): string | null {
    try {
        const value = window.localStorage.getItem(STORAGE_KEY);

        return value !== null && /^[a-z]{2}$/.test(value) ? value : null;
    } catch {
        return null;
    }
}

/** Applies a locale to the document (the i18n observer refetches the theme messages) and stores it. */
export function storeLocale(locale: string): void {
    try {
        window.localStorage.setItem(STORAGE_KEY, locale);
    } catch {
        // A blocked localStorage only means the choice is not remembered.
    }
    document.documentElement.lang = locale;
}

/** Re-applies the remembered locale when the switcher is enabled (the server renders `en`). */
export function applyStoredLocale(): void {
    const stored = readStoredLocale();
    if (stored !== null && document.documentElement.lang !== stored) document.documentElement.lang = stored;
}
