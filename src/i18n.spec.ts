import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

const NAMESPACE = 'ext-plasma-theme::messages';
const MESSAGES: Readonly<Record<string, unknown>> = {
    en: { shell: { greeting: 'Hello {{name}}', only_english: 'Only {{count}} here', nested: { deep: 'Deep' } } },
    es: { shell: { greeting: 'Hola {{name}}' } },
};

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

function localeOf(url: string): string {
    return new URL(url, 'https://panel.test').searchParams.get('locale') ?? '';
}

function answer(body: unknown, status = 200): Promise<Response> {
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

function answerWithMessages(url: string): Promise<Response> {
    const locale = localeOf(url);

    return answer({ [locale]: { [NAMESPACE]: MESSAGES[locale] } });
}

/** The module keeps its messages for the life of the page; every test starts with a fresh page. */
async function freshI18n() {
    vi.resetModules();

    return import('./i18n');
}

const requestedLocales = () => fetchMock.mock.calls.map(([url]) => localeOf(url));

beforeEach(() => {
    document.documentElement.lang = 'en';
    fetchMock.mockReset().mockImplementation(answerWithMessages);
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute('lang');
});

describe('useT', () => {
    test('returns the full key until the messages arrive, then the translated text', async () => {
        const { useT } = await freshI18n();
        const { result } = renderHook(() => useT('shell'));

        expect(result.current.ready).toBe(false);
        expect(result.current.t('greeting', { name: 'Ada' })).toBe('shell.greeting');

        await waitFor(() => expect(result.current.ready).toBe(true));
        expect(result.current.t('greeting', { name: 'Ada' })).toBe('Hello Ada');
        expect(result.current.t('nested.deep')).toBe('Deep');
        expect(result.current.locale).toBe('en');
    });

    test('asks the panel for one locale and the theme namespace, with the session', async () => {
        const { useT } = await freshI18n();
        const { result } = renderHook(() => useT('shell'));
        await waitFor(() => expect(result.current.ready).toBe(true));

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0]!;
        expect(url).toBe('/locales/locale.json?locale=en&namespace=ext-plasma-theme%3A%3Amessages');
        expect(init).toEqual({ credentials: 'same-origin', headers: { Accept: 'application/json' } });
    });

    test('views share one request, and a view mounted later needs none', async () => {
        const { useT } = await freshI18n();
        const { result } = renderHook(() => [useT('shell'), useT('login')] as const);
        await waitFor(() => expect(result.current[0].ready).toBe(true));

        const later = renderHook(() => useT('shell'));

        expect(later.result.current.t('nested.deep')).toBe('Deep');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    test('another language falls back to English for a missing text, and to the key when neither has it', async () => {
        document.documentElement.lang = 'es';
        const { useT } = await freshI18n();
        const { result } = renderHook(() => useT('shell'));

        await waitFor(() => expect(result.current.t('only_english', { count: 2 })).toBe('Only 2 here'));
        expect(result.current.t('greeting', { name: 'Ada' })).toBe('Hola Ada');
        expect(result.current.t('absent')).toBe('shell.absent');
        expect(result.current.t('greeting.name')).toBe('shell.greeting.name');
        expect(result.current.t('nested')).toBe('shell.nested');
        expect(requestedLocales().sort()).toEqual(['en', 'es']);
    });

    test('shows the key while the English fallback has not arrived', async () => {
        document.documentElement.lang = 'es';
        fetchMock.mockImplementation((url) =>
            localeOf(url) === 'en' ? new Promise<Response>(() => undefined) : answerWithMessages(url)
        );
        const { useT } = await freshI18n();
        const { result } = renderHook(() => useT('shell'));

        await waitFor(() => expect(result.current.ready).toBe(true));
        expect(result.current.t('only_english')).toBe('shell.only_english');
    });

    test('follows a language change on <html> without a reload', async () => {
        const { useT } = await freshI18n();
        const { result } = renderHook(() => useT('shell'));
        await waitFor(() => expect(result.current.t('greeting', { name: 'Ada' })).toBe('Hello Ada'));

        await act(async () => {
            document.documentElement.lang = 'es';
        });

        await waitFor(() => expect(result.current.t('greeting', { name: 'Ada' })).toBe('Hola Ada'));
        expect(result.current.locale).toBe('es');
        expect(requestedLocales()).toEqual(['en', 'es']);
    });

    test.each(['', 'es-AR', 'ESP', 'e'])(
        'reads English when <html lang> is %j, which the panel refuses',
        async (lang) => {
            document.documentElement.lang = lang;
            const { useT } = await freshI18n();
            const { result } = renderHook(() => useT('shell'));

            await waitFor(() => expect(result.current.t('nested.deep')).toBe('Deep'));
            expect(requestedLocales()).toEqual(['en']);
        }
    );

    test.each([
        ['an HTTP error', () => answer({ en: { [NAMESPACE]: MESSAGES.en } }, 422)],
        ['a network failure', () => Promise.reject(new TypeError('Failed to fetch'))],
        ['a body without the namespace', () => answer({ en: {} })],
        ['a body that is a list', () => answer([])],
        ['a namespace that is a list', () => answer({ en: { [NAMESPACE]: [] } })],
    ])('%s leaves the keys on screen and stops loading', async (_case, respond) => {
        fetchMock.mockImplementation(respond);
        const { useT } = await freshI18n();
        const { result } = renderHook(() => useT('shell'));

        await waitFor(() => expect(result.current.ready).toBe(true));
        expect(result.current.t('nested.deep')).toBe('shell.nested.deep');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});

describe('interpolate', () => {
    test('replaces every known placeholder, also numbers and spaced ones', async () => {
        const { interpolate } = await freshI18n();

        expect(interpolate('{{ used }} of {{total}} ({{used}})', { used: 0, total: '10' })).toBe('0 of 10 (0)');
    });

    test('keeps a placeholder nobody gave a value for', async () => {
        const { interpolate } = await freshI18n();

        expect(interpolate('Hello {{name}}', {})).toBe('Hello {{name}}');
        expect(interpolate('Hello {{name}}')).toBe('Hello {{name}}');
    });
});

test('intlLocale gives Intl a usable tag even without a locale', async () => {
    const { intlLocale } = await freshI18n();

    expect(intlLocale('es')).toBe('es');
    expect(intlLocale('')).toBe('en');
});
