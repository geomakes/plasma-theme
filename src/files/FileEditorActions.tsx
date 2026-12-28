import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { cn } from '../ui/cn';

/** Stitch "Plasma Server - File Editor": the save control is quiet until there is something to save. */
const SAVED_BUTTON =
    'inline-flex h-8 shrink-0 items-center justify-center gap-xs rounded-sm border border-light-outline bg-light-surface px-md font-label text-label-md text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-on-surface disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface';

const DIRTY_BUTTON =
    'inline-flex h-8 shrink-0 items-center justify-center gap-xs rounded-sm border border-transparent bg-light-primary px-md font-label text-label-md text-light-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary';

/** The editor's save/create action; a read-only file offers no write control. */
export default function FileEditorActions({ model, className }: ViewProps<'server.files.editor.actions'>) {
    const { t } = useT('files');

    if (model.readOnly) return null;

    const highlighted = model.dirty || model.isNew;

    return (
        <button
            type='button'
            disabled={model.saving}
            aria-busy={model.saving || undefined}
            onClick={() => void model.save().catch(() => undefined)}
            className={cn(highlighted ? DIRTY_BUTTON : SAVED_BUTTON, className)}
        >
            {model.saving ? (
                <>
                    <span className='plasma-editor-spinner' aria-hidden='true' />
                    <span>{t('saving')}</span>
                </>
            ) : (
                <>
                    <Icon name='save' className='text-body-md' />
                    <span>{model.isNew ? t('create_file') : t('save_file')}</span>
                </>
            )}
        </button>
    );
}
