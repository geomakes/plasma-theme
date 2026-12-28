import { useSyncExternalStore } from 'react';

/*
 * IP privacy: addresses marked with the `plasma-ip` class are blurred while the visitor keeps this on
 * (the default). The choice lives in localStorage and is mirrored on `<html data-plasma-blur-ips>` so
 * the stylesheet can blur every marked address without each view reading the setting.
 */

export const BLUR_IPS_STORAGE_KEY = 'plasma_blur_ips';
export const BLUR_IPS_ATTRIBUTE = 'data-plasma-blur-ips';

const listeners = new Set<() => void>();

function readStoredChoice(): boolean {
    try {
        return window.localStorage.getItem(BLUR_IPS_STORAGE_KEY) !== 'false';
    } catch {
        // Storage can be unavailable (privacy modes); blurring is the safe default.
        return true;
    }
}

function mirrorOnDocument(blur: boolean): void {
    document.documentElement.setAttribute(BLUR_IPS_ATTRIBUTE, blur ? 'true' : 'false');
}

export function getBlurIps(): boolean {
    return readStoredChoice();
}

export function setBlurIps(blur: boolean): void {
    try {
        window.localStorage.setItem(BLUR_IPS_STORAGE_KEY, blur ? 'true' : 'false');
    } catch {
        // Keep the choice for this page even when it cannot be stored.
    }
    mirrorOnDocument(blur);
    listeners.forEach((listener) => listener());
}

/** Writes the stored choice onto `<html>` once, so the stylesheet blurs addresses from the first paint. */
export function applyStoredIpPrivacy(): void {
    mirrorOnDocument(readStoredChoice());
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

/** Whether IP addresses are blurred, and a setter that stores the choice. */
export function useBlurIps(): readonly [boolean, (blur: boolean) => void] {
    const blur = useSyncExternalStore(subscribe, getBlurIps, () => true);

    return [blur, setBlurIps];
}
