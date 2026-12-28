import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { EditorIntro } from './EditorIntro';
import { useAnnounceEditor } from './editorReady';

function Editor({ shown }: { readonly shown: boolean }) {
    useAnnounceEditor(shown);

    return null;
}

const page = (shown: boolean) => (
    <>
        <EditorIntro />
        <Editor shown={shown} />
    </>
);
const splash = () => document.querySelector('[data-plasma-intro]');
const leaving = () => splash()?.classList.contains('plasma-intro-leave');
const pass = (time: number) => act(() => vi.advanceTimersByTimeAsync(time));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('the Theme Editor opening', () => {
    test.each([
        [2500, 420, false],
        [250, 80, true],
    ])('plays for %i ms and fades for %i ms (reduced motion: %s)', async (play, fade, reduced) => {
        vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduced-motion') }));
        render(page(true));
        expect(splash()).not.toBeNull();

        await pass(play - 1);
        expect(leaving()).toBe(false);
        await pass(1);
        expect(leaving()).toBe(true);
        await pass(fade - 1);
        expect(splash()).not.toBeNull();
        await pass(1);
        expect(splash()).toBeNull();
        await pass(20_000);
        expect(splash()).toBeNull();
    });

    test('stays until a slow editor is ready', async () => {
        const { rerender } = render(page(false));
        await pass(6000);
        expect(leaving()).toBe(false);

        rerender(page(true));
        expect(leaving()).toBe(true);
        await pass(420);
        expect(splash()).toBeNull();
    });

    test('gives way after ten seconds when the editor never arrives', async () => {
        render(page(false));
        await pass(9999);
        expect(leaving()).toBe(false);
        await pass(1);
        expect(leaving()).toBe(true);
        await pass(420);
        expect(splash()).toBeNull();
    });
});
