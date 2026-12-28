import { act, cleanup, render } from '@testing-library/react';
import { createTestFileEditor } from '@pterodactyl/sdk/testing';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getEditorCursor } from './editorStatus';
import MonacoCodeEditor, { monacoLanguageFor } from './MonacoCodeEditor';

interface EditorOptions {
    readonly value: string;
    readonly language: string;
    readonly readOnly: boolean;
}

/** An in-memory stand-in for Monaco, which needs a real layout engine: it keeps text, language and caret. */
const monaco = vi.hoisted(() => {
    const state = {
        host: null as HTMLElement | null,
        text: '',
        language: '',
        readOnly: false,
        hasModel: true,
        position: { lineNumber: 1, column: 1 } as { lineNumber: number; column: number } | null,
        disposed: false,
        writes: 0,
        languageChanges: 0,
        commands: new Map<number, () => void>(),
        contentListeners: new Set<() => void>(),
        cursorListeners: new Set<() => void>(),
    };
    const textModel = { getLanguageId: () => state.language };
    const listen = (listeners: Set<() => void>) => (listener: () => void) => {
        listeners.add(listener);
        return { dispose: () => listeners.delete(listener) };
    };

    return { state, textModel, listen };
});

vi.mock('monaco-editor/editor/editor.api', () => ({
    KeyMod: { CtrlCmd: 2048 },
    KeyCode: { KeyS: 49 },
    editor: {
        defineTheme: vi.fn(),
        create: (host: HTMLElement, options: EditorOptions) => {
            const { state } = monaco;
            Object.assign(state, {
                host,
                text: options.value,
                language: options.language,
                readOnly: options.readOnly,
            });

            return {
                getValue: () => state.text,
                setValue: (text: string) => {
                    state.text = text;
                    state.writes += 1;
                    for (const listener of state.contentListeners) listener();
                },
                getModel: () => (state.hasModel ? monaco.textModel : null),
                getPosition: () => state.position,
                updateOptions: (next: { readonly readOnly: boolean }) => {
                    state.readOnly = next.readOnly;
                },
                onDidChangeModelContent: monaco.listen(state.contentListeners),
                onDidChangeCursorPosition: monaco.listen(state.cursorListeners),
                addCommand: (keys: number, run: () => void) => state.commands.set(keys, run),
                dispose: () => {
                    state.disposed = true;
                },
            };
        },
        setModelLanguage: (_model: unknown, language: string) => {
            monaco.state.language = language;
            monaco.state.languageChanges += 1;
        },
    },
}));
vi.mock('monaco-editor/basic-languages/monaco.contribution', () => ({}));
vi.mock('monaco-editor/editor/editor.worker?worker', () => ({
    default: class {
        readonly kind = 'editor-worker';
    },
}));

const { state } = monaco;

beforeEach(() => {
    Object.assign(state, { hasModel: true, position: { lineNumber: 1, column: 1 }, disposed: false });
    Object.assign(state, { writes: 0, languageChanges: 0 });
    state.commands.clear();
});

afterEach(cleanup);

function type(text: string): void {
    state.text = text;
    act(() => {
        for (const listener of state.contentListeners) listener();
    });
}

describe('monacoLanguageFor', () => {
    test('maps the MIME types of the panel and falls back to plain text', () => {
        expect(monacoLanguageFor('text/x-yaml')).toBe('yaml');
        expect(monacoLanguageFor('text/x-properties')).toBe('ini');
        expect(monacoLanguageFor('application/x-unknown')).toBe('plaintext');
    });
});

describe('MonacoCodeEditor', () => {
    test('opens the document in the theme host with its text, language and read-only state', () => {
        const model = createTestFileEditor({ content: 'a: 1', language: 'text/x-yaml', readOnly: true });
        const { container } = render(<MonacoCodeEditor model={model} />);

        expect(state.host).toBe(container.firstElementChild);
        expect(state).toMatchObject({ text: 'a: 1', language: 'yaml', readOnly: true });
        expect(state).toMatchObject({ writes: 0, languageChanges: 0 });
        expect(window.MonacoEnvironment?.getWorker()).toMatchObject({ kind: 'editor-worker' });
    });

    test('reports every edit and saves with Ctrl+S through the newest model', () => {
        const stale = createTestFileEditor({ content: 'one', change: vi.fn(), save: vi.fn() });
        const change = vi.fn();
        const save = vi.fn().mockResolvedValue(true);
        const { rerender } = render(<MonacoCodeEditor model={stale} />);
        rerender(<MonacoCodeEditor model={{ ...stale, change, save }} />);

        type('one two');
        expect(change).toHaveBeenCalledExactlyOnceWith('one two');

        state.commands.get(2048 | 49)?.();
        expect(save).toHaveBeenCalledOnce();
        expect(stale.change).not.toHaveBeenCalled();
        expect(stale.save).not.toHaveBeenCalled();
    });

    test('follows outside changes of the text, but never rewrites what was just typed', () => {
        const model = createTestFileEditor({ content: 'one' });
        const { rerender } = render(<MonacoCodeEditor model={model} />);

        type('typed');
        rerender(<MonacoCodeEditor model={{ ...model, content: 'typed' }} />);
        expect(state.writes).toBe(0);

        rerender(<MonacoCodeEditor model={{ ...model, content: 'reloaded' }} />);
        expect(state).toMatchObject({ text: 'reloaded', writes: 1 });
    });

    test('follows the language and the read-only state', () => {
        const model = createTestFileEditor({ language: 'text/x-yaml', readOnly: false });
        const { rerender } = render(<MonacoCodeEditor model={model} />);

        rerender(<MonacoCodeEditor model={{ ...model, language: 'application/json', readOnly: true }} />);
        expect(state).toMatchObject({ language: 'json', readOnly: true, languageChanges: 1 });

        // Another MIME type of the same Monaco language changes nothing.
        rerender(<MonacoCodeEditor model={{ ...model, language: 'application/x-json', readOnly: true }} />);
        expect(state.languageChanges).toBe(1);
    });

    test('ignores a language change while Monaco has no document', () => {
        const model = createTestFileEditor({ language: 'text/x-yaml' });
        const { rerender } = render(<MonacoCodeEditor model={model} />);
        state.hasModel = false;

        rerender(<MonacoCodeEditor model={{ ...model, language: 'application/json' }} />);

        expect(state).toMatchObject({ language: 'yaml', languageChanges: 0 });
    });

    test('publishes the caret for the status bar and clears everything on unmount', () => {
        const { unmount } = render(<MonacoCodeEditor model={createTestFileEditor()} />);
        expect(getEditorCursor()).toEqual({ line: 1, column: 1 });

        state.position = { lineNumber: 4, column: 9 };
        for (const listener of state.cursorListeners) listener();
        expect(getEditorCursor()).toEqual({ line: 4, column: 9 });

        // Monaco has no position while its document is detached: the last one stays.
        state.position = null;
        for (const listener of state.cursorListeners) listener();
        expect(getEditorCursor()).toEqual({ line: 4, column: 9 });

        unmount();
        expect(getEditorCursor()).toBeNull();
        expect(state.disposed).toBe(true);
        expect(state.contentListeners.size + state.cursorListeners.size).toBe(0);
    });
});
