import { useSyncExternalStore } from 'react';

/** The caret position the Monaco canvas reports for the IDE status bar. */
export interface EditorCursor {
    readonly line: number;
    readonly column: number;
}

let cursor: EditorCursor | null = null;
const listeners = new Set<() => void>();

/** Called by the Monaco canvas on every caret move; `null` when the canvas unmounts. */
export function setEditorCursor(next: EditorCursor | null): void {
    if (next?.line === cursor?.line && next?.column === cursor?.column) return;
    cursor = next;
    for (const listener of listeners) listener();
}

export function getEditorCursor(): EditorCursor | null {
    return cursor;
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

/** The caret position, or null while the Panel's CodeMirror canvas is the active editor. */
export function useEditorCursor(): EditorCursor | null {
    return useSyncExternalStore(subscribe, getEditorCursor, getEditorCursor);
}
