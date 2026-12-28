import { useEffect } from 'react';
import { usePanelHost } from '../core/panelHost';

/** Titles the document while `title` is set, restoring the previous title on unmount. */
export function useDocumentTitle(title: string | null): void {
    const previewed = usePanelHost() !== null;

    useEffect(() => {
        if (title === null || previewed) return undefined;
        const previous = document.title;
        document.title = title;

        return () => {
            document.title = previous;
        };
    }, [title, previewed]);
}
