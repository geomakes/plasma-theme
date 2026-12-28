import { useCallback, useSyncExternalStore } from 'react';
import { usePanelHost } from '../core/panelHost';

/** Whether a media query matches now; follows changes. False where matchMedia is missing. */
export function useMediaQuery(query: string): boolean {
    const view = usePanelHost()?.window ?? window;
    const subscribe = useCallback(
        (onChange: () => void) => {
            if (typeof view.matchMedia !== 'function') return () => undefined;
            const list = view.matchMedia(query);
            list.addEventListener('change', onChange);

            return () => list.removeEventListener('change', onChange);
        },
        [query, view]
    );
    const snapshot = () => typeof view.matchMedia === 'function' && view.matchMedia(query).matches;

    return useSyncExternalStore(subscribe, snapshot, () => false);
}

/** The `lg` breakpoint where the sidebar stops being a drawer (Tailwind 64rem). */
export const DESKTOP_QUERY = '(min-width: 64rem)';
