import { ChevronDown } from 'lucide-react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { cn } from '../ui/cn';

/** Syntax-highlighting picker for the open document, drawn as the IDE status-bar language chip. */
export default function FileEditorLanguage({ model, className }: ViewProps<'server.files.editor.language'>) {
    const { t } = useT('files');
    const known = model.languages.some((language) => language.mime === model.language);

    return (
        <span className={cn('relative inline-flex min-w-0 items-center', className)}>
            <select
                value={model.language}
                disabled={model.saving}
                aria-label={t('language_label')}
                onChange={(event) => model.setLanguage(event.currentTarget.value)}
                className='h-6 max-w-full cursor-pointer appearance-none rounded-sm border-0 bg-transparent py-0 pr-4 pl-0 font-mono text-mono-sm text-light-secondary transition-colors duration-state-change ease-state-change hover:text-light-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary disabled:cursor-not-allowed disabled:opacity-50 dark:text-dark-secondary dark:hover:text-dark-on-surface dark:focus:ring-dark-primary'
            >
                {!known && (
                    <option value={model.language}>{model.language === '' ? 'text/plain' : model.language}</option>
                )}
                {model.languages.map((language) => (
                    <option key={language.mime} value={language.mime}>
                        {language.name}
                    </option>
                ))}
            </select>
            <ChevronDown className='pointer-events-none absolute right-0 size-3 opacity-60' aria-hidden />
        </span>
    );
}
