import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { toast } from '@pterodactyl/sdk';
import { createTestFileEditor, preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme, type FileEditorModel, type FileEditorPageModel } from '@pterodactyl/sdk/theme';
import { resetThemeOverlay, setThemeSettingsPreview } from '../core/themeOverlay';
import { copyText } from '../ui/clipboard';
import { setEditorCursor } from './editorStatus';
import FileEditorCanvas from './FileEditorCanvas';
import { filesViews } from './index';
import { resetTestLocale } from './testI18n';
import { managerModel } from './testSupport';

vi.mock('../i18n', async () => {
    const { useTestT, intlLocale } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group), intlLocale };
});

vi.mock('../ui/clipboard', () => ({ copyText: vi.fn() }));

// Monaco itself has its own spec; here only which editor the canvas picks matters.
vi.mock('./MonacoCodeEditor', () => ({
    default: ({ model }: { readonly model: FileEditorModel }) => <div data-testid='monaco'>{model.content}</div>,
}));

const themes = [defineTheme({ views: filesViews })];
let rendered: RenderedView | undefined;

beforeAll(async () => {
    await preloadTheme(themes);
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
    resetThemeOverlay();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

/** A model whose editor canvas is a plain stub: the chrome is what these tests inspect. */
function editorModel(overrides: Partial<FileEditorModel> = {}): FileEditorModel {
    return createTestFileEditor({
        ...overrides,
        Editor: () => <div data-testid='editor-body'>code</div>,
    });
}

describe('page.server.files.editor', () => {
    test('shows the editor header and a loading state while the file loads', () => {
        rendered = renderView('page.server.files.editor', { themes, fixture: 'loading' });

        expect(screen.getByRole('heading', { level: 1, name: 'File editor' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Back to files' })).not.toBeNull();
        expect(screen.getByRole('status', { name: 'Loading file...' })).not.toBeNull();
    });

    test('shows the failure with a way back when the file cannot be read', () => {
        const back = vi.fn();
        const model: FileEditorPageModel = {
            breadcrumbs: [{ name: 'container', path: '/', destination: null }],
            file: 'server.properties',
            loading: false,
            error: 'The file is too large to edit in the browser.',
            back,
        };
        rendered = renderView('page.server.files.editor', { themes, model });

        expect(screen.getByRole('heading', { name: 'The file could not be opened' })).not.toBeNull();
        expect(screen.getByText('The file is too large to edit in the browser.')).not.toBeNull();
        const backButtons = screen.getAllByRole('button', { name: 'Back to files' });
        expect(backButtons.length).toBeGreaterThanOrEqual(1);
        fireEvent.click(backButtons[backButtons.length - 1] ?? backButtons[0] ?? document.body);
        expect(back).toHaveBeenCalledTimes(1);
    });
});

describe('server.files.editor', () => {
    test('renders the IDE-style pane: file tab, save action, editor canvas and path', () => {
        const save = vi.fn().mockResolvedValue(true);
        rendered = renderView('server.files.editor', { themes, model: editorModel({ dirty: true, save }) });

        expect(screen.getByText('server.properties')).not.toBeNull();
        expect(screen.getByText('Unsaved changes')).not.toBeNull();
        expect(screen.getByText('/home/container/config/server.properties')).not.toBeNull();
        expect(screen.getByTestId('editor-body')).not.toBeNull();
        expect(screen.getByRole('region', { name: 'File content' })).not.toBeNull();
        expect(screen.getByRole('combobox', { name: 'Syntax highlighting' })).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Save file' }));
        expect(save).toHaveBeenCalledTimes(1);
    });

    test('a read-only file hides the save action and shows the badge', () => {
        rendered = renderView('server.files.editor', { themes, model: editorModel({ readOnly: true, dirty: false }) });

        expect(screen.getByText('Read only')).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Save file' })).toBeNull();
        expect(screen.queryByText('Unsaved changes')).toBeNull();
    });

    test('a new file is labelled and offers Create file', () => {
        rendered = renderView('server.files.editor', {
            themes,
            model: editorModel({ name: '', isNew: true, path: '/', dirty: false, content: '' }),
        });

        expect(screen.getAllByText('New file').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByRole('button', { name: 'Create file' })).not.toBeNull();
        expect(screen.getByText('/home/container/')).not.toBeNull();
    });

    test('a saving document disables the action and shows progress', () => {
        rendered = renderView('server.files.editor', { themes, model: editorModel({ saving: true, dirty: true }) });

        const save = screen.getByRole('button', { name: 'Saving...' });
        expect(save).toHaveProperty('disabled', true);
        expect(screen.getByRole('button', { name: 'Saving...' })).not.toBeNull();
    });

    test('explains .pteroignore only while editing that file', () => {
        rendered = renderView('server.files.editor', {
            themes,
            model: editorModel({ path: '/.pteroignore', name: '.pteroignore', content: '*.log\n' }),
        });
        expect(screen.getByText(/You are editing a \.pteroignore file\./)).not.toBeNull();

        rendered = renderView('server.files.editor', { themes, model: editorModel() });
        expect(screen.queryByText(/You are editing a \.pteroignore file\./)).toBeNull();
    });
    test('draws the Stitch editor chrome: copy action, size, caret, indentation and encoding', () => {
        rendered = renderView('server.files.editor', {
            themes,
            model: editorModel({ name: 'config.json', path: '/config.json', content: '{\n  "name": "Plasma"\n}\n' }),
        });

        expect(screen.getByRole('button', { name: 'Copy' })).not.toBeNull();
        expect(screen.getByText('23 B')).not.toBeNull();
        expect(screen.getByText('Ln 1, Col 1')).not.toBeNull();
        expect(screen.getByText('Spaces: 2')).not.toBeNull();
        expect(screen.getByText('UTF-8')).not.toBeNull();
    });

    test('boxes the editor path breadcrumb like the Stitch file editor', () => {
        rendered = renderView('page.server.files.editor', {
            themes,
            model: {
                breadcrumbs: [
                    { name: 'container', path: '/', destination: null },
                    { name: 'config', path: '/config', destination: null },
                ],
                file: 'server.properties',
                loading: false,
                error: null,
                back: vi.fn(),
            },
        });

        const path = screen.getByRole('navigation', { name: 'File path' });
        expect(path.className).toContain('rounded-sm');
        expect(path.className).toContain('border');
        expect(path.textContent).toContain('container');
        expect(path.textContent).toContain('server.properties');
    });
});

describe('editor breadcrumb', () => {
    test('links the folders above the file and calls an unnamed document a new file', () => {
        const { newFileDestination } = managerModel();
        rendered = renderView('page.server.files.editor', {
            themes,
            model: {
                breadcrumbs: [
                    { name: 'container', path: '/', destination: newFileDestination },
                    { name: 'config', path: '/config', destination: null },
                ],
                file: null,
                loading: false,
                error: null,
                back: vi.fn(),
            },
        });
        const path = within(screen.getByRole('navigation', { name: 'File path' }));

        expect(path.getAllByRole('link').map((link) => link.textContent)).toEqual(['container']);
        expect(path.getByText('config')).not.toBeNull();
        expect(path.getByText('New file')).not.toBeNull();
    });
});

describe('editor chrome', () => {
    function renderEditor(overrides: Partial<FileEditorModel>): void {
        rendered = renderView('server.files.editor', { themes, model: editorModel(overrides) });
    }

    test('copies the content, confirms it and goes back to the copy icon', async () => {
        vi.useFakeTimers();
        const success = vi.spyOn(toast, 'success').mockImplementation(() => '');
        vi.mocked(copyText).mockResolvedValue(true);
        renderEditor({ content: 'motd=Plasma' });
        const button = screen.getByRole('button', { name: 'Copy' });
        const idleIcon = button.querySelector('svg')?.innerHTML;

        await act(async () => fireEvent.click(button));
        expect(copyText).toHaveBeenLastCalledWith('motd=Plasma');
        expect(success).toHaveBeenCalledOnce();
        expect(button.querySelector('svg')?.innerHTML).not.toBe(idleIcon);

        act(() => vi.advanceTimersByTime(1500));
        expect(button.querySelector('svg')?.innerHTML).toBe(idleIcon);
    });

    test('says so when the browser refuses to copy', async () => {
        const success = vi.spyOn(toast, 'success').mockImplementation(() => '');
        const error = vi.spyOn(toast, 'error').mockImplementation(() => '');
        vi.mocked(copyText).mockResolvedValue(false);
        renderEditor({});

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy' })));

        expect(error).toHaveBeenCalledOnce();
        expect(success).not.toHaveBeenCalled();
    });

    test.each([
        ['tabs', 'root:\n\tchild: 1', 'Tabs: 4'],
        ['four spaces', 'root:\n    child: 1', 'Spaces: 4'],
        ['no indentation', 'root: 1', 'Spaces: 2'],
        ['an alignment wider than any indentation', 'a\n            b', 'Spaces: 2'],
    ])('reads the indentation from the content: %s', (_case, content, label) => {
        renderEditor({ content });

        expect(screen.getByText(label)).not.toBeNull();
    });

    test('measures the size in bytes and switches unit above a kilobyte', () => {
        renderEditor({ content: 'ñ' });
        expect(screen.getByText('2 B')).not.toBeNull();

        renderEditor({ content: 'x'.repeat(2048) });
        expect(screen.getByText(/^2(\.0+)? KiB$/)).not.toBeNull();
    });

    test('follows the caret and completes a relative path', () => {
        renderEditor({ path: 'config/server.properties' });
        act(() => setEditorCursor({ line: 12, column: 5 }));

        expect(screen.getByText('Ln 12, Col 5')).not.toBeNull();
        expect(screen.getByText('/home/container/config/server.properties')).not.toBeNull();
        act(() => setEditorCursor(null));
        expect(screen.getByText('Ln 1, Col 1')).not.toBeNull();
    });

    test('a new document that already has a name keeps the badge beside it', () => {
        renderEditor({ name: 'notes.txt', isNew: true });

        expect(screen.getByText('notes.txt')).not.toBeNull();
        expect(screen.getByText('New file')).not.toBeNull();
    });
});

describe('editor pieces', () => {
    test('the language picker changes the syntax mode', () => {
        const setLanguage = vi.fn();
        rendered = renderView('server.files.editor.language', {
            themes,
            model: editorModel({
                language: 'text/x-properties',
                languages: [
                    { mime: 'text/plain', name: 'Plain text' },
                    { mime: 'text/x-properties', name: 'Properties' },
                ],
                setLanguage,
            }),
        });

        const select = screen.getByRole('combobox', { name: 'Syntax highlighting' });
        expect(select).toHaveProperty('value', 'text/x-properties');
        fireEvent.change(select, { target: { value: 'text/plain' } });
        expect(setLanguage).toHaveBeenCalledWith('text/plain');
    });

    test('the actions block renders nothing for a read-only document', () => {
        rendered = renderView('server.files.editor.actions', { themes, model: editorModel({ readOnly: true }) });
        expect(rendered.container.textContent).toBe('');
    });

    test('the canvas shows the saving veil while a save runs', () => {
        rendered = renderView('server.files.editor.canvas', { themes, model: editorModel({ saving: true }) });

        expect(screen.getByRole('region', { name: 'File content' }).getAttribute('aria-busy')).toBe('true');
        expect(screen.getByTestId('editor-body')).not.toBeNull();
        expect(screen.getByText('Saving...')).not.toBeNull();
    });

    test('the notice block is empty for ordinary files', () => {
        rendered = renderView('server.files.editor.notice', { themes, model: editorModel() });
        expect(rendered.container.textContent).toBe('');
    });

    test('a refused save leaves the action ready for another try', async () => {
        const save = vi.fn().mockRejectedValue(new Error('offline'));
        rendered = renderView('server.files.editor.actions', { themes, model: editorModel({ dirty: true, save }) });
        const button = screen.getByRole('button', { name: 'Save file' });

        await act(async () => fireEvent.click(button));

        expect(save).toHaveBeenCalledOnce();
        expect(button).toHaveProperty('disabled', false);
    });

    test.each([
        ['application/x-custom', 'application/x-custom'],
        ['', 'text/plain'],
    ])('the picker keeps an unlisted syntax "%s" selected as %s', (language, label) => {
        rendered = renderView('server.files.editor.language', {
            themes,
            model: editorModel({ language, languages: [{ mime: 'text/css', name: 'CSS' }] }),
        });
        const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Syntax highlighting' });

        expect(select.value).toBe(language);
        expect(select.selectedOptions[0]?.textContent).toBe(label);
        expect(select.options).toHaveLength(2);
    });

    test('the canvas loads Monaco instead of the panel editor when the theme asks for it', async () => {
        setThemeSettingsPreview({ file_manager: 'monaco' });
        // renderView only draws synchronously; the lazy Monaco chunk needs a root that retries Suspense.
        const { unmount } = render(<FileEditorCanvas model={editorModel({ content: 'a: 1' })} Default={() => null} />);
        expect(screen.getByText('Loading files...')).not.toBeNull();

        expect((await screen.findByTestId('monaco')).textContent).toBe('a: 1');
        expect(screen.queryByTestId('editor-body')).toBeNull();
        unmount();
    });
});
