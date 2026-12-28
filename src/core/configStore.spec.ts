import { afterEach, expect, test } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useProviderConfig } from './config';
import {
    getRawProviderConfig,
    setProviderConfig,
    setProviderConfigPreview,
    updateProviderConfig,
    useCopyrightText,
    useRawProviderConfig,
} from './configStore';

afterEach(() => {
    cleanup();
    setProviderConfigPreview(null);
    setProviderConfig({});
});

test('setup publishes the delivered config', () => {
    setProviderConfig({ site_name: 'Nebula' });

    expect(getRawProviderConfig().site_name).toBe('Nebula');
});

test('an editor save merges over the delivered values and re-renders readers', () => {
    setProviderConfig({ site_name: 'Nebula', show_topbar: true });
    const { result } = renderHook(() => useProviderConfig());

    act(() => updateProviderConfig({ show_topbar: false }));

    expect(result.current.show_topbar).toBe(false);
    expect(result.current.site_name).toBe('Nebula');
});

test('the footer text is null when absent (guests) or blank', () => {
    setProviderConfig({ copyright_text: '  ' });
    expect(renderHook(() => useCopyrightText()).result.current).toBeNull();

    setProviderConfig({ copyright_text: 'Nebula © 2026' });
    expect(renderHook(() => useCopyrightText()).result.current).toBe('Nebula © 2026');
});

test('a delivered config that is not an object reads as empty, and a new one replaces the old', () => {
    setProviderConfig({ site_name: 'Nebula', show_topbar: true });
    setProviderConfig({ site_name: 'Orion' });
    expect(getRawProviderConfig()).toEqual({ site_name: 'Orion' });

    for (const broken of [null, 'text', ['list'], undefined]) {
        setProviderConfig({ site_name: 'Nebula' });
        setProviderConfig(broken);
        expect(getRawProviderConfig()).toEqual({});
    }
});

test('the store keeps its own copy, so changing the delivered object later changes nothing', () => {
    const raw = { site_name: 'Nebula' };
    setProviderConfig(raw);

    raw.site_name = 'Changed';

    expect(getRawProviderConfig().site_name).toBe('Nebula');
});

test('a draft shows over the delivered values and discarding it shows them again', () => {
    setProviderConfig({ site_name: 'Nebula', show_topbar: true });
    const { result } = renderHook(() => useRawProviderConfig());

    act(() => setProviderConfigPreview({ site_name: 'Draft' }));
    expect(result.current).toEqual({ site_name: 'Draft', show_topbar: true });

    act(() => setProviderConfigPreview(null));
    expect(result.current).toEqual({ site_name: 'Nebula', show_topbar: true });
});

test('a save while a draft is open stays under the draft, and shows once the draft is discarded', () => {
    setProviderConfig({ site_name: 'Nebula' });
    setProviderConfigPreview({ site_name: 'Draft', show_topbar: false });

    updateProviderConfig({ site_name: 'Saved', copyright_text: 'Saved text' });
    expect(getRawProviderConfig()).toEqual({
        site_name: 'Draft',
        show_topbar: false,
        copyright_text: 'Saved text',
    });

    setProviderConfigPreview(null);
    expect(getRawProviderConfig()).toEqual({ site_name: 'Saved', copyright_text: 'Saved text' });
});

test('the footer text ignores a value that is not text', () => {
    setProviderConfig({ copyright_text: 2026 });
    expect(renderHook(() => useCopyrightText()).result.current).toBeNull();
});
