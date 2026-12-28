import { lazy, Suspense } from 'react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { usePlasmaSettings } from '../core/themeSettings';
import { useT } from '../i18n';
import { cn } from '../ui/cn';

const MonacoCodeEditor = lazy(() => import('./MonacoCodeEditor'));

/**
 * The file's text editor (already bound to the document by core) with a saving veil. The theme's
 * `file_manager` setting picks the editor: `codemirror` (default) renders the Panel's own canvas,
 * `monaco` the lazy-loaded Monaco editor bound to the same document model.
 */
export default function FileEditorCanvas({ model, className }: ViewProps<'server.files.editor.canvas'>) {
    const { t } = useT('files');
    const { file_manager: fileManager } = usePlasmaSettings();
    const monaco = fileManager === 'monaco';

    return (
        <div
            role='region'
            aria-label={t('editor_canvas_label')}
            aria-busy={model.saving}
            className={cn('relative min-h-64 overflow-hidden bg-terminal', className)}
            data-plasma-editor={monaco ? 'monaco' : 'codemirror'}
        >
            {monaco ? (
                <Suspense
                    fallback={
                        <div className='flex h-[50dvh] min-h-64 items-center justify-center'>
                            <span className='plasma-editor-spinner plasma-editor-spinner-light' aria-hidden='true' />
                            <span className='sr-only'>{t('loading')}</span>
                        </div>
                    }
                >
                    <MonacoCodeEditor model={model} />
                </Suspense>
            ) : (
                <model.Editor />
            )}
            {model.saving && (
                <div className='pointer-events-none absolute inset-0 flex items-center justify-center bg-terminal/60'>
                    <span className='plasma-editor-spinner plasma-editor-spinner-light' aria-hidden='true' />
                    <span className='sr-only'>{t('saving')}</span>
                </div>
            )}
        </div>
    );
}
