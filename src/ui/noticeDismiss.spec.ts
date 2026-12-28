import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { announcementDismissKey, dismissNotice, isNoticeDismissed } from './noticeDismiss';

/** jsdom in this SDK test setup has no Storage; the theme only needs the Storage interface. */
function memoryStorage(): Storage {
    const data = new Map<string, string>();

    return {
        get length() {
            return data.size;
        },
        clear: () => data.clear(),
        getItem: (key) => data.get(key) ?? null,
        key: (index) => [...data.keys()][index] ?? null,
        removeItem: (key) => {
            data.delete(key);
        },
        setItem: (key, value) => {
            data.set(key, value);
        },
    };
}

beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { value: memoryStorage(), configurable: true, writable: true });
    Object.defineProperty(window, 'sessionStorage', { value: memoryStorage(), configurable: true, writable: true });
});

afterEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
});

describe('notice dismissals', () => {
    test('a dismissed notice is remembered in localStorage', () => {
        expect(isNoticeDismissed('plasma:test:a')).toBe(false);

        dismissNotice('plasma:test:a');

        expect(isNoticeDismissed('plasma:test:a')).toBe(true);
        expect(window.localStorage.getItem('plasma:test:a')).toBe('1');
    });

    test('transient notices use the session storage', () => {
        dismissNotice('plasma:test:session', 'session');

        expect(window.sessionStorage.getItem('plasma:test:session')).toBe('1');
        expect(window.localStorage.getItem('plasma:test:session')).toBeNull();
        expect(isNoticeDismissed('plasma:test:session')).toBe(true);
    });

    test('the announcement key changes when the announcement is edited', () => {
        const original = announcementDismissKey(7, 'Maintenance', 'Back at 22:00');
        const edited = announcementDismissKey(7, 'Maintenance', 'Back at 23:00');

        expect(original).not.toBe(edited);
        expect(announcementDismissKey(7, 'Maintenance', 'Back at 22:00')).toBe(original);
        expect(original).toContain('plasma:announcement:7:');
    });
});

describe('blocked storage', () => {
    const refuse = () => {
        throw new DOMException('Storage is blocked', 'SecurityError');
    };

    test('a dismissal still hides the notice when the browser refuses to open the storage', () => {
        for (const name of ['localStorage', 'sessionStorage']) {
            Object.defineProperty(window, name, { get: refuse, configurable: true });
        }

        expect(isNoticeDismissed('plasma:test:blocked')).toBe(false);
        dismissNotice('plasma:test:blocked');
        expect(isNoticeDismissed('plasma:test:blocked')).toBe(true);

        for (const name of ['localStorage', 'sessionStorage']) {
            Object.defineProperty(window, name, { value: memoryStorage(), configurable: true, writable: true });
        }
    });

    test('a dismissal still hides the notice when reading and writing fail', () => {
        vi.spyOn(window.localStorage, 'getItem').mockImplementation(refuse);
        vi.spyOn(window.localStorage, 'setItem').mockImplementation(refuse);

        expect(isNoticeDismissed('plasma:test:full')).toBe(false);
        dismissNotice('plasma:test:full');
        expect(isNoticeDismissed('plasma:test:full')).toBe(true);
    });
});

test('an untitled announcement has a stable key that differs from a titled one', () => {
    const untitled = announcementDismissKey(7, null, null);

    expect(announcementDismissKey(7, '', '')).toBe(untitled);
    expect(announcementDismissKey(7, 'Maintenance', null)).not.toBe(untitled);
    expect(announcementDismissKey(7, null, 'Back at 22:00')).not.toBe(untitled);
    expect(announcementDismissKey(8, null, null)).not.toBe(untitled);
});

test('a stored dismissal from an earlier visit counts, any other stored value does not', () => {
    window.localStorage.setItem('plasma:test:earlier', '1');
    window.localStorage.setItem('plasma:test:other', '0');

    expect(isNoticeDismissed('plasma:test:earlier')).toBe(true);
    expect(isNoticeDismissed('plasma:test:other')).toBe(false);
});
