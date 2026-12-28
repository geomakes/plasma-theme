import { useSyncExternalStore } from 'react';
import { isRecord } from './records';

/*
 * The provider config of this page, as delivered (unparsed). `setup` publishes what the panel sent;
 * the Theme Editor publishes what it saved, so the shell follows a save without a
 * reload. Parsing lives in config.ts (zod), which only lazily loaded modules import: this store is
 * imported by the theme entry, which must stay small (THEMES.md "Loading with lazyView").
 */

type RawConfig = Readonly<Record<string, unknown>>;

let delivered: RawConfig = {};
let draft: RawConfig | null = null;
/** What readers get: the delivered values under the Theme Editor's draft. */
let current: RawConfig = delivered;
const listeners = new Set<() => void>();

function publish(next: RawConfig, nextDraft: RawConfig | null = draft): void {
    delivered = next;
    draft = nextDraft;
    current = draft === null ? delivered : { ...delivered, ...draft };
    listeners.forEach((listener) => listener());
}

/** Replaces the config: `setup({ config })` calls it with what the panel delivered. */
export function setProviderConfig(raw: unknown): void {
    publish(isRecord(raw) ? { ...raw } : {});
}

/** Merges saved values over the delivered ones, e.g. after the editor's PATCH succeeded. */
export function updateProviderConfig(saved: RawConfig): void {
    publish({ ...delivered, ...saved });
}

/** Shows unsaved values on the page while the Theme Editor is open; null shows the delivered ones again. */
export function setProviderConfigPreview(values: RawConfig | null): void {
    publish(delivered, values);
}

export function getRawProviderConfig(): RawConfig {
    return current;
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

/** The delivered config object; a new object (so a re-render) whenever it is published again. */
export function useRawProviderConfig(): RawConfig {
    return useSyncExternalStore(subscribe, getRawProviderConfig, getRawProviderConfig);
}

/** The footer text, read without the schema so the eager PageFooter does not pull zod into the entry. */
export function useCopyrightText(): string | null {
    const value = useRawProviderConfig().copyright_text;

    return typeof value === 'string' && value.trim() !== '' ? value : null;
}
