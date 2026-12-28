import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
    SIDE_CONSOLE_MAX_WIDTH,
    SIDE_CONSOLE_MIN_WIDTH,
    clampSideConsoleWidth,
    isConsoleRoute,
    readSideConsoleOpen,
    readStoredSideConsoleWidth,
    storeSideConsoleOpen,
    storeSideConsoleWidth,
} from './sideConsoleWidth';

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
});

afterEach(() => {
    window.localStorage.clear();
    document.cookie = 'plasma_side_console_open=; Max-Age=0; Path=/';
});

describe('clampSideConsoleWidth', () => {
    test('clamps to the 280-720 range and rounds to whole pixels', () => {
        expect(SIDE_CONSOLE_MIN_WIDTH).toBe(280);
        expect(SIDE_CONSOLE_MAX_WIDTH).toBe(720);
        expect(clampSideConsoleWidth(200)).toBe(280);
        expect(clampSideConsoleWidth(900)).toBe(720);
        expect(clampSideConsoleWidth(420.6)).toBe(421);
        expect(clampSideConsoleWidth(380)).toBe(380);
    });

    test('falls back to the configured width when the value is unusable', () => {
        expect(clampSideConsoleWidth(Number.NaN)).toBe(380);
        expect(clampSideConsoleWidth(Number.NaN, 500)).toBe(500);
        expect(clampSideConsoleWidth(Number.NaN, 9000)).toBe(720);
    });
});

describe('side console persistence helpers', () => {
    test('stores and reads the dragged width, clamped', () => {
        expect(readStoredSideConsoleWidth()).toBeNull();
        storeSideConsoleWidth(900);
        expect(readStoredSideConsoleWidth()).toBe(720);
        storeSideConsoleWidth(310.4);
        expect(readStoredSideConsoleWidth()).toBe(310);
    });

    test('ignores a malformed stored width', () => {
        window.localStorage.setItem('plasma_side_console_width', 'wide');
        expect(readStoredSideConsoleWidth()).toBeNull();
    });

    test('remembers open state in the Plasma cookie', () => {
        expect(readSideConsoleOpen()).toBeNull();
        storeSideConsoleOpen(true);
        expect(readSideConsoleOpen()).toBe(true);
        expect(document.cookie).toContain('plasma_side_console_open=1');
        storeSideConsoleOpen(false);
        expect(readSideConsoleOpen()).toBe(false);
    });
});

describe('isConsoleRoute', () => {
    test('matches only the server root route, with or without a trailing slash', () => {
        expect(isConsoleRoute('/server/abc123', 'abc123')).toBe(true);
        expect(isConsoleRoute('/server/abc123/', 'abc123')).toBe(true);
        expect(isConsoleRoute('/server/abc123/dashboard', 'abc123')).toBe(false);
        expect(isConsoleRoute('/server/abc123/files', 'abc123')).toBe(false);
        expect(isConsoleRoute('/server/other', 'abc123')).toBe(false);
    });
});

test('a browser that refuses storage has no remembered width and storing one does not fail', () => {
    Object.defineProperty(window, 'localStorage', {
        get: () => {
            throw new DOMException('Storage is blocked', 'SecurityError');
        },
        configurable: true,
    });

    expect(readStoredSideConsoleWidth()).toBeNull();
    expect(() => storeSideConsoleWidth(400)).not.toThrow();
    Object.defineProperty(window, 'localStorage', { value: memoryStorage(), configurable: true, writable: true });
});

test('the site root is never the console of a server', () => {
    expect(isConsoleRoute('/', 'abc123')).toBe(false);
});
