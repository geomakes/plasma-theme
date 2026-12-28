import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { cn } from '../ui/cn';

/** Explains what a `.pteroignore` file does before its content; nothing for any other file. */
export default function FileEditorNotice({ model, className }: ViewProps<'server.files.editor.notice'>) {
    const { t } = useT('files');

    if (!model.name.endsWith('.pteroignore')) return null;

    return (
        <div
            className={cn(
                'mx-md mt-md rounded-sm border border-light-secondary/25 bg-light-secondary/10 p-md font-body text-body-sm text-light-on-surface dark:border-dark-secondary/25 dark:bg-dark-secondary/10 dark:text-dark-on-surface',
                className
            )}
        >
            {t('pteroignore_notice')}
        </div>
    );
}
