import { afterEach, describe, expect, test, vi } from 'vitest';
import { copyText } from './clipboard';

/*
 * copyText uses the async Clipboard API when the page is a secure context and falls back to a
 * hidden textarea + execCommand for plain-http panels. The fallback must always clean up the
 * textarea and report false when nothing worked (never throw into the click handler).
 */

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');

/** jsdom does not implement document.execCommand; install a stub that can observe the textarea. */
function setExecCommand(implementation: (command: string) => boolean): ReturnType<typeof vi.fn> {
    const spy = vi.fn(implementation);
    Object.defineProperty(document, 'execCommand', { value: spy, configurable: true, writable: true });
    return spy;
}

function setClipboard(clipboard: unknown): void {
    Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true, writable: true });
}

function setSecureContext(secure: boolean): void {
    Object.defineProperty(window, 'isSecureContext', { value: secure, configurable: true, writable: true });
}

afterEach(() => {
    vi.restoreAllMocks();
    if (originalClipboard === undefined) {
        // jsdom exposes navigator.clipboard only when it exists; remove our override.
        Reflect.deleteProperty(navigator, 'clipboard');
    } else {
        Object.defineProperty(navigator, 'clipboard', originalClipboard);
    }
    delete (window as unknown as { isSecureContext?: boolean }).isSecureContext;
    for (const field of document.querySelectorAll('textarea[readonly]')) field.remove();
    if (originalExecCommand === undefined) Reflect.deleteProperty(document, 'execCommand');
    else Object.defineProperty(document, 'execCommand', originalExecCommand);
});

describe('copyText', () => {
    test('uses the async Clipboard API in a secure context', async () => {
        const writeText = vi.fn(async () => undefined);
        setClipboard({ writeText });
        setSecureContext(true);
        const exec = setExecCommand(() => true);

        await expect(copyText('docker logs abc')).resolves.toBe(true);
        expect(writeText).toHaveBeenCalledWith('docker logs abc');
        expect(exec).not.toHaveBeenCalled();
        expect(document.querySelector('textarea[readonly]')).toBeNull();
    });

    test('falls back to execCommand when the Clipboard API is unavailable', async () => {
        setClipboard(undefined);
        setSecureContext(false);
        let copied = '';
        const exec = setExecCommand(() => {
            copied = document.querySelector<HTMLTextAreaElement>('textarea[readonly]')?.value ?? '';
            return true;
        });

        await expect(copyText('hello world')).resolves.toBe(true);
        expect(exec).toHaveBeenCalledWith('copy');
        expect(copied).toBe('hello world');
        expect(document.querySelector('textarea[readonly]')).toBeNull();
    });

    test('does not touch the Clipboard API when it is missing even in a secure context', async () => {
        setClipboard(undefined);
        setSecureContext(true);
        setExecCommand(() => true);

        await expect(copyText('secure but legacy')).resolves.toBe(true);
        expect(document.querySelector('textarea[readonly]')).toBeNull();
    });

    test('falls back when the Clipboard API rejects (permission denied / not focused)', async () => {
        const writeText = vi.fn(async () => {
            throw new Error('NotAllowedError');
        });
        setClipboard({ writeText });
        setSecureContext(true);
        const exec = setExecCommand(() => true);

        await expect(copyText('fallback')).resolves.toBe(true);
        expect(writeText).toHaveBeenCalledWith('fallback');
        expect(exec).toHaveBeenCalledWith('copy');
        expect(document.querySelector('textarea[readonly]')).toBeNull();
    });

    test('resolves false when execCommand reports failure or throws, and still cleans up', async () => {
        setClipboard(undefined);
        setSecureContext(false);

        setExecCommand(() => false);
        await expect(copyText('nope')).resolves.toBe(false);
        expect(document.querySelector('textarea[readonly]')).toBeNull();

        setExecCommand(() => {
            throw new Error('unsupported');
        });
        await expect(copyText('nope')).resolves.toBe(false);
        expect(document.querySelector('textarea[readonly]')).toBeNull();
    });

    test('falls back on a non-secure context even when the Clipboard API exists, and prepares the textarea', async () => {
        const writeText = vi.fn(async () => undefined);
        setClipboard({ writeText });
        setSecureContext(false);
        let field: HTMLTextAreaElement | null = null;
        let selection: [number, number] = [-1, -1];
        const exec = setExecCommand(() => {
            field = document.querySelector<HTMLTextAreaElement>('textarea[readonly]');
            selection = [field?.selectionStart ?? -1, field?.selectionEnd ?? -1];
            return true;
        });

        await expect(copyText('http panel')).resolves.toBe(true);

        expect(writeText).not.toHaveBeenCalled();
        expect(exec).toHaveBeenCalledWith('copy');
        // Assigned inside the execCommand callback, so TypeScript cannot narrow it: cast once.
        const captured = field as HTMLTextAreaElement | null;
        expect(captured).not.toBeNull();
        expect(captured?.readOnly).toBe(true);
        expect(captured?.style.position).toBe('fixed');
        expect(captured?.style.opacity).toBe('0');
        expect(selection).toEqual([0, 'http panel'.length]);
        expect(document.querySelector('textarea')).toBeNull();
    });
});
