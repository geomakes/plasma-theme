import { useSyncExternalStore } from 'react';

/**
 * The bridge between the announcement dialog and the live preview. While the dialog edits an
 * announcement it publishes the whole draft here, so the preview shows the typed title, message,
 * type, style, icon and enabled state before anything is saved.
 */
export interface AnnouncementDraft {
    /** Null while creating a new announcement. */
    readonly id: number | null;
    readonly enabled: boolean;
    readonly type: string;
    readonly placement: string;
    readonly variation: string;
    readonly icon: string;
    readonly title: string;
    readonly text: string;
    readonly buttonLabel: string;
    readonly buttonLink: string;
}

let draft: AnnouncementDraft | null = null;
const listeners = new Set<() => void>();

function emit(): void {
    for (const listener of listeners) listener();
}

/** Published by the dialog on every field change; cleared when the dialog closes. */
export function setAnnouncementDraft(next: AnnouncementDraft | null): void {
    draft = next;
    emit();
}

export function getAnnouncementDraft(): AnnouncementDraft | null {
    return draft;
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

export function useAnnouncementPreview(): { readonly draft: AnnouncementDraft | null } {
    return { draft: useSyncExternalStore(subscribe, getAnnouncementDraft, getAnnouncementDraft) };
}
