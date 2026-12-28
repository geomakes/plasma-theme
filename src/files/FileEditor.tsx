import { useState } from 'react';
import { bytesToString, toast } from '@pterodactyl/sdk';
import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT, type Translate } from '../i18n';
import { Icon } from '../icons';
import { copyText } from '../ui/clipboard';
import { useEditorCursor } from './editorStatus';
import { cn } from '../ui/cn';

const BADGE =
    'inline-flex shrink-0 items-center rounded-full bg-light-surface-container-high px-sm py-0.5 font-label text-label-sm text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant';
const BADGE_WARNING =
    'inline-flex shrink-0 items-center rounded-full bg-light-warning/15 px-sm py-0.5 font-label text-label-sm text-light-warning dark:bg-dark-warning/15 dark:text-dark-warning';
const BADGE_ERROR =
    'inline-flex shrink-0 items-center rounded-full bg-light-error/15 px-sm py-0.5 font-label text-label-sm text-light-error dark:bg-dark-error/15 dark:text-dark-primary-text';

const COPY_BUTTON =
    'inline-flex h-8 shrink-0 items-center gap-xs rounded-sm border border-light-outline bg-light-surface px-sm font-label text-label-sm text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:border-light-primary/50 hover:text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:border-dark-primary/50 dark:hover:text-dark-on-surface';

/** "214 B" under a kilobyte (the Stitch chrome bar), the shared byte formatter above that. */
function formatSize(bytes: number): string {
    return bytes < 1024 ? `${bytes} B` : bytesToString(bytes);
}

/** "Spaces: 2" or "Tabs: 4" from the document's first indented line. */
function indentLabel(content: string, t: Translate): string {
    if (/^\t/m.test(content)) return t('status_indent_tabs', { size: 4 });

    const matched = content.match(/^( +)\S/m);
    const width = matched?.[1]?.length ?? 2;

    return width > 0 && width <= 8
        ? t('status_indent_spaces', { size: width })
        : t('status_indent_spaces', { size: 2 });
}

/**
 * `server.files.editor`: the Stitch "Plasma Server - File Editor" card — an editor chrome bar
 * (file name, size, copy and save / create), the panel's CodeMirror canvas or the theme's Monaco
 * canvas, and an IDE status bar (caret position, indentation, encoding, syntax picker and the
 * absolute path).
 */
export default function FileEditor({ model, className }: ViewProps<'server.files.editor'>) {
    const { t } = useT('files');
    const cursor = useEditorCursor();
    const [copied, setCopied] = useState(false);
    const path = `/home/container${model.path.startsWith('/') ? model.path : `/${model.path}`}`;
    const name = model.name === '' ? t('new_file_badge') : model.name;
    const size = formatSize(new TextEncoder().encode(model.content).length);
    const line = cursor?.line ?? 1;
    const column = cursor?.column ?? 1;

    const copy = async (): Promise<void> => {
        if (await copyText(model.content)) {
            setCopied(true);
            toast.success(t('copy_file_copied'));
            window.setTimeout(() => setCopied(false), 1500);
        } else {
            toast.error(t('copy_file_failed'));
        }
    };

    return (
        <section
            className={cn(
                'flex min-w-0 flex-col overflow-hidden rounded-lg border border-light-outline bg-light-surface-container dark:border-dark-outline dark:bg-dark-surface-container',
                className
            )}
            data-plasma-editor=''
            aria-label={t('editor_title')}
        >
            {/* Editor chrome bar: file identity, size and actions. */}
            <div className='flex flex-wrap items-center justify-between gap-md border-b border-light-outline bg-light-surface-container-high/60 px-lg py-sm dark:border-dark-outline dark:bg-dark-surface-container-high/60'>
                <div className='flex min-w-0 items-center gap-sm'>
                    <Icon name='data_object' className='text-body-md text-light-secondary dark:text-dark-secondary' />
                    <span className='truncate font-mono text-mono-md font-medium text-light-on-surface dark:text-dark-on-surface'>
                        {name}
                    </span>
                    <span className='shrink-0 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {size}
                    </span>
                    {model.isNew && model.name !== '' && <span className={BADGE}>{t('new_file_badge')}</span>}
                    {model.readOnly && <span className={BADGE_ERROR}>{t('read_only')}</span>}
                    {!model.readOnly && model.dirty && <span className={BADGE_WARNING}>{t('unsaved')}</span>}
                </div>
                <div className='flex items-center gap-sm'>
                    <button
                        type='button'
                        onClick={() => void copy()}
                        className={COPY_BUTTON}
                        title={t('copy_file')}
                        aria-label={t('copy_file')}
                    >
                        <Icon name={copied ? 'check_circle' : 'content_copy'} className='text-body-md' />
                        <span>{t('copy_file')}</span>
                    </button>
                    <View name='server.files.editor.actions' model={model} />
                </div>
            </div>

            <View name='server.files.editor.notice' model={model} />

            <div className='flex-1 bg-terminal'>
                <View name='server.files.editor.canvas' model={model} />
            </div>

            {/* IDE status bar: caret, indentation, encoding, syntax and path. */}
            <div className='flex flex-wrap items-center justify-between gap-md border-t border-light-outline bg-light-surface-container-high/50 px-lg py-xs font-mono text-mono-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container-high/50 dark:text-dark-on-surface-variant'>
                <div className='flex items-center gap-lg tabular-nums'>
                    <span>{t('status_cursor', { line, column })}</span>
                    <span>{indentLabel(model.content, t)}</span>
                    <span>{t('status_encoding')}</span>
                </div>
                <div className='flex min-w-0 items-center gap-lg'>
                    <View name='server.files.editor.language' model={model} />
                    <span className='min-w-0 truncate' title={t('path_label')}>
                        {path}
                    </span>
                </div>
            </div>
        </section>
    );
}
