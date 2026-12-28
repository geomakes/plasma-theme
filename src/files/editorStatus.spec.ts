import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { setEditorCursor, useEditorCursor } from './editorStatus';

afterEach(() => act(() => setEditorCursor(null)));

describe('useEditorCursor', () => {
    test('is null until an editor reports its caret and follows every move', () => {
        const { result } = renderHook(() => useEditorCursor());
        expect(result.current).toBeNull();

        act(() => setEditorCursor({ line: 3, column: 7 }));
        expect(result.current).toEqual({ line: 3, column: 7 });

        act(() => setEditorCursor({ line: 3, column: 8 }));
        expect(result.current).toEqual({ line: 3, column: 8 });

        act(() => setEditorCursor(null));
        expect(result.current).toBeNull();
    });

    test('does not render again when the caret is reported at the same place', () => {
        let renders = 0;
        renderHook(() => {
            renders += 1;
            return useEditorCursor();
        });
        act(() => setEditorCursor({ line: 1, column: 1 }));
        const before = renders;

        act(() => setEditorCursor({ line: 1, column: 1 }));

        expect(renders).toBe(before);
    });

    test('stops listening after unmount', () => {
        const { result, unmount } = renderHook(() => useEditorCursor());
        unmount();

        act(() => setEditorCursor({ line: 9, column: 9 }));

        expect(result.current).toBeNull();
    });
});
