import { lazyView, type ThemeViews } from '@pterodactyl/sdk/theme';

/**
 * The server Files views, ready to spread into the theme's `views`: the page, the file browser
 * (manager + its toolbar/list/selection blocks), the row details and the editor page with its
 * pieces. Every one is a `lazyView`, so the file manager and the CodeMirror-backed editor only
 * load when a files route opens.
 */
export const filesViews = {
    'page.server.files': lazyView(() => import('./FilesPage')),
    'page.server.files.editor': lazyView(() => import('./EditorPage')),
    'server.files.manager': lazyView(() => import('./FileManager')),
    'server.files.manager.toolbar': lazyView(() => import('./FileManagerToolbar')),
    'server.files.manager.list': lazyView(() => import('./FileManagerList')),
    'server.files.manager.selection': lazyView(() => import('./FileManagerSelection')),
    'server.files.details': lazyView(() => import('./FileDetails')),
    'server.files.editor': lazyView(() => import('./FileEditor')),
    'server.files.editor.notice': lazyView(() => import('./FileEditorNotice')),
    'server.files.editor.canvas': lazyView(() => import('./FileEditorCanvas')),
    'server.files.editor.language': lazyView(() => import('./FileEditorLanguage')),
    'server.files.editor.actions': lazyView(() => import('./FileEditorActions')),
} satisfies ThemeViews;
