import { useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/basic-languages/monaco.contribution';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import type { FileEditorModel } from '@pterodactyl/sdk/theme';
import { setEditorCursor } from './editorStatus';

/*
 * The optional Monaco editor (`file_manager = monaco`). The Panel's own canvas is CodeMirror; when
 * the theme setting asks for Monaco this lazy-loaded component takes over the document through the
 * same `FileEditorModel` contract: it starts from `content`, reports every edit with `change`,
 * saves on Ctrl/⌘+S and follows the language and read-only state. The basic-languages bundle gives
 * syntax highlighting without the full language services; the editor worker ships in the theme.
 */

interface MonacoEnvironment {
    getWorker: () => Worker;
}

declare global {
    interface Window {
        MonacoEnvironment?: MonacoEnvironment;
    }
}

window.MonacoEnvironment = { getWorker: () => new EditorWorker() };

/** MIME type (the model's `language`) → Monaco language id. */
const MONACO_LANGUAGE_BY_MIME: Readonly<Record<string, string>> = {
    'text/x-csrc': 'cpp',
    'text/x-c++src': 'cpp',
    'text/x-csharp': 'csharp',
    'text/css': 'css',
    'text/x-scss': 'scss',
    'text/x-sass': 'scss',
    'text/x-cassandra': 'sql',
    'text/x-dockerfile': 'dockerfile',
    'text/x-gfm': 'markdown',
    'text/x-go': 'go',
    'text/html': 'html',
    'text/x-java': 'java',
    'text/javascript': 'javascript',
    'text/ecmascript': 'javascript',
    'application/javascript': 'javascript',
    'application/x-javascript': 'javascript',
    'application/ecmascript': 'javascript',
    'application/json': 'json',
    'application/x-json': 'json',
    'text/x-lua': 'lua',
    'text/x-markdown': 'markdown',
    'text/x-mariadb': 'mysql',
    'text/x-mssql': 'sql',
    'text/x-mysql': 'mysql',
    'text/x-php': 'php',
    'application/x-httpd-php': 'php',
    'application/x-httpd-php-open': 'php',
    'text/x-pgsql': 'pgsql',
    'text/x-properties': 'ini',
    'text/x-python': 'python',
    'text/x-ruby': 'ruby',
    'text/x-rustsrc': 'rust',
    'text/x-sh': 'shell',
    'application/x-sh': 'shell',
    'text/x-sql': 'sql',
    'text/x-sqlite': 'sql',
    'text/x-toml': 'ini',
    'application/typescript': 'typescript',
    'script/x-vue': 'html',
    'text/x-vue': 'html',
    'application/xml': 'xml',
    'text/xml': 'xml',
    'text/x-yaml': 'yaml',
    'text/yaml': 'yaml',
};

export function monacoLanguageFor(mime: string): string {
    return MONACO_LANGUAGE_BY_MIME[mime] ?? 'plaintext';
}

const HOST_CLASS = 'h-[50dvh] min-h-64 w-full sm:h-[calc(100dvh-26rem)] sm:min-h-80 lg:h-[calc(100dvh-27rem)]';

export default function MonacoCodeEditor({ model }: { readonly model: FileEditorModel }) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
    const latest = useRef(model);
    latest.current = model;

    useEffect(() => {
        const host = hostRef.current;
        if (host === null) return undefined;

        // The Stitch "Plasma Server - File Editor" viewport: deep terminal surface, crimson active
        // line / caret and the JetBrains Mono the theme already loads.
        monaco.editor.defineTheme('plasma-terminal', {
            base: 'vs-dark',
            inherit: true,
            rules: [],
            colors: {
                'editor.background': '#080a0d',
                'editor.foreground': '#f3f4f6',
                'editorGutter.background': '#080a0d',
                'editorLineNumber.foreground': '#6b7280',
                'editorLineNumber.activeForeground': '#ff6b78',
                'editor.lineHighlightBackground': '#14171c',
                'editor.selectionBackground': '#262b31',
                'editorCursor.foreground': '#f3f4f6',
            },
        });

        const editor = monaco.editor.create(host, {
            value: latest.current.content,
            language: monacoLanguageFor(latest.current.language),
            theme: 'plasma-terminal',
            readOnly: latest.current.readOnly,
            automaticLayout: true,
            minimap: { enabled: true, renderCharacters: false },
            fontSize: 13,
            lineHeight: 22,
            fontFamily: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
            scrollBeyondLastLine: false,
            padding: { top: 12, bottom: 12 },
            renderLineHighlight: 'all',
            overviewRulerLanes: 0,
            hideCursorInOverviewRuler: true,
            wordWrap: 'off',
            contextmenu: false,
        });
        editorRef.current = editor;

        const subscription = editor.onDidChangeModelContent(() => {
            latest.current.change(editor.getValue());
        });
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
            void latest.current.save();
        });

        const reportCursor = (): void => {
            const position = editor.getPosition();
            if (position !== null) setEditorCursor({ line: position.lineNumber, column: position.column });
        };
        const cursorSubscription = editor.onDidChangeCursorPosition(reportCursor);
        reportCursor();

        return () => {
            cursorSubscription.dispose();
            subscription.dispose();
            setEditorCursor(null);
            editor.dispose();
            editorRef.current = null;
        };
    }, []);

    // External changes (a reload, save-as) replace the buffer; keystrokes arrive here equal to it.
    useEffect(() => {
        const editor = editorRef.current;
        if (editor !== null && editor.getValue() !== model.content) editor.setValue(model.content);
    }, [model.content]);

    useEffect(() => {
        const editor = editorRef.current;
        const textModel = editor?.getModel() ?? null;
        const language = monacoLanguageFor(model.language);
        if (textModel !== null && textModel.getLanguageId() !== language)
            monaco.editor.setModelLanguage(textModel, language);
    }, [model.language]);

    useEffect(() => {
        editorRef.current?.updateOptions({ readOnly: model.readOnly });
    }, [model.readOnly]);

    return <div ref={hostRef} className={HOST_CLASS} data-plasma-monaco='' />;
}
