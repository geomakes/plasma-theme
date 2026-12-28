import { useEffect, useSyncExternalStore } from 'react';

/*
 * Tells the opening animation, which the shell draws while the editor's code is still on its way,
 * that the editor has something to show. Kept apart from the editor so the shell does not load it.
 */

let ready = false;
const listeners = new Set<() => void>();

function publish(value: boolean): void {
    ready = value;
    listeners.forEach((listener) => listener());
}

/** Called by the editor: `shown` once it draws its controls or its error page. */
export function useAnnounceEditor(shown: boolean): void {
    useEffect(() => {
        if (!shown) return undefined;
        publish(true);

        return () => publish(false);
    }, [shown]);
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

export function useEditorReady(): boolean {
    return useSyncExternalStore(subscribe, () => ready);
}
