import { useEffect } from 'react';

/**
 * Focuses the element with the given id after mount when `enabled` is true.
 *
 * This replaces the JSX `autoFocus` attribute: dialogs and first fields still receive focus when
 * they appear, but through a React effect that runs after paint and re-evaluates when the condition
 * changes (e.g. an inline icon picker that opens later), instead of a DOM attribute that forces
 * focus during HTML parsing and cannot react to state.
 */
export function useAutoFocus(id: string, enabled = true): void {
    useEffect(() => {
        if (enabled) document.getElementById(id)?.focus();
    }, [enabled, id]);
}
