import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { applyStoredIpPrivacy, getBlurIps, setBlurIps, useBlurIps } from './privacy';

const stored = new Map<string, string>();
const mirrored = () => document.documentElement.getAttribute('data-plasma-blur-ips');

function blockStorage(): void {
    const refuse = () => {
        throw new DOMException('Storage is blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
}

beforeEach(() => {
    stored.clear();
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => stored.set(key, value),
    });
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute('data-plasma-blur-ips');
});

test('addresses are blurred until the visitor turns it off, and the choice is stored', () => {
    expect(getBlurIps()).toBe(true);

    setBlurIps(false);
    expect(getBlurIps()).toBe(false);
    expect(stored.get('plasma_blur_ips')).toBe('false');
    expect(mirrored()).toBe('false');

    setBlurIps(true);
    expect(getBlurIps()).toBe(true);
    expect(stored.get('plasma_blur_ips')).toBe('true');
    expect(mirrored()).toBe('true');
});

test('the stored choice reaches <html> when the page loads', () => {
    applyStoredIpPrivacy();
    expect(mirrored()).toBe('true');

    stored.set('plasma_blur_ips', 'false');
    applyStoredIpPrivacy();
    expect(mirrored()).toBe('false');
});

test('every reader follows a change made by one of them', () => {
    const first = renderHook(() => useBlurIps());
    const second = renderHook(() => useBlurIps());
    expect(second.result.current[0]).toBe(true);

    act(() => first.result.current[1](false));

    expect(first.result.current[0]).toBe(false);
    expect(second.result.current[0]).toBe(false);
});

test('blocked storage blurs by default and still applies a choice to this page', () => {
    blockStorage();

    expect(getBlurIps()).toBe(true);
    setBlurIps(false);
    expect(mirrored()).toBe('false');
});
