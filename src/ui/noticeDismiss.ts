import { useSyncExternalStore } from 'react';

/*
 * Dismissal store for the floating notices (announcements, RAM alert, console notice, dashboard
 * warnings). A dismissal is remembered per browser: announcements live in localStorage (they are
 * admin-authored content and stay gone until their text changes), transient notices live in
 * sessionStorage. A small in-memory set keeps the dismissal working when storage is blocked.
 */

export type NoticeScope = 'local' | 'session';

const memory = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

function emit(): void {
    version += 1;
    for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

function snapshot(): number {
    return version;
}

function storage(scope: NoticeScope): Storage | null {
    if (typeof window === 'undefined') return null;
    try {
        return scope === 'local' ? window.localStorage : window.sessionStorage;
    } catch {
        return null;
    }
}

export function isNoticeDismissed(key: string): boolean {
    if (memory.has(key)) return true;
    try {
        return storage('local')?.getItem(key) === '1' || storage('session')?.getItem(key) === '1';
    } catch {
        return false;
    }
}

export function dismissNotice(key: string, scope: NoticeScope = 'local'): void {
    memory.add(key);
    try {
        storage(scope)?.setItem(key, '1');
    } catch {
        /* Storage blocked: the in-memory dismissal still hides the notice for this page view. */
    }
    emit();
}

/** Re-renders the caller whenever any notice is dismissed (snapshot: the store version). */
export function useNoticeVersion(): number {
    return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** A stable key per announcement; editing its title or text shows it again. */
export function announcementDismissKey(id: number, title: string | null, text: string | null): string {
    const source = `${id}|${title ?? ''}|${text ?? ''}`;
    let hash = 5381;
    for (let index = 0; index < source.length; index += 1) {
        hash = ((hash << 5) + hash + source.charCodeAt(index)) >>> 0;
    }

    return `plasma:announcement:${id}:${hash.toString(36)}`;
}
