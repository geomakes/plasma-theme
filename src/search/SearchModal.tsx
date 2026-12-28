import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { LoaderCircle, SearchX, TextSearch } from 'lucide-react';
import { Portal, usePanelNavigate } from '@pterodactyl/sdk';
import type { AppSearchModel, AppSearchResult } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { SearchResultRow } from './SearchResultRow';

/** Elements the dialog's Tab trap may move focus to; matched anchors with `tabIndex=-1` are filtered. */
const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const ICON_ACTION = [
    'inline-flex shrink-0 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors',
    'hover:bg-light-surface-container-high hover:text-light-on-surface',
    'dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
].join(' ');

const KEYCAP = [
    'rounded-sm border border-light-outline bg-light-surface-container px-1.5 py-0.5 font-mono text-mono-sm text-light-on-surface',
    'dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface',
].join(' ');

function Hint({ keycap, label }: { readonly keycap: string; readonly label: string }) {
    return (
        <span className='inline-flex items-center gap-1'>
            <kbd className={KEYCAP}>{keycap}</kbd>
            <span>{label}</span>
        </span>
    );
}

export interface SearchModalProps {
    readonly model: AppSearchModel;
    readonly dialogId: string;
}

/**
 * The Stitch "Search servers" dialog. Its single input is a combobox over a listbox of the results
 * the engine model provides: arrows move the active option, Enter opens it and Escape closes.
 */
export function SearchModal({ model, dialogId }: SearchModalProps) {
    const { t } = useT('search');
    const navigate = usePanelNavigate();
    const baseId = useId();
    const titleId = `${baseId}-title`;
    const inputId = `${baseId}-input`;
    const helpId = `${baseId}-help`;
    const listId = `${baseId}-list`;
    const optionId = (index: number) => `${baseId}-option-${index}`;
    const dialogRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const [activeIndex, setActiveIndex] = useState(-1);

    const { results, loading, searched, error, field } = model;
    const value = field.fieldProps.value;
    const count = results.length;
    const showList = error === null && !loading && count > 0;
    const showEmpty = error === null && !loading && searched && count === 0;
    const showLoading = error === null && loading;
    const showBody = error !== null || showLoading || showList || showEmpty;
    const activeResult = activeIndex >= 0 && activeIndex < count ? results[activeIndex] : undefined;
    const activeOptionId = showList && activeResult !== undefined ? optionId(activeIndex) : undefined;

    // A new term (or result set) starts with nothing active; Enter still opens the first result.
    useEffect(() => {
        setActiveIndex(-1);
    }, [results, value, loading, searched, error]);

    // Lock the page, move focus into the input and give it back to the trigger on close.
    useEffect(() => {
        const previouslyFocused =
            document.activeElement instanceof HTMLElement && document.activeElement !== document.body
                ? document.activeElement
                : null;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        inputRef.current?.focus({ preventScroll: true });

        return () => {
            document.body.style.overflow = previousOverflow;
            previouslyFocused?.focus({ preventScroll: true });
        };
    }, []);

    // Escape works wherever focus is in the dialog (or on the page); Tab cycles inside the dialog.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.isComposing) return;

            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                model.close();

                return;
            }

            if (event.key !== 'Tab') return;

            const dialog = dialogRef.current;
            if (dialog === null) return;

            const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
                (element) => element.tabIndex >= 0
            );
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (first === undefined || last === undefined) {
                event.preventDefault();
                dialog.focus();

                return;
            }

            const active = document.activeElement;
            if (!(active instanceof HTMLElement) || !dialog.contains(active)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();

                return;
            }
            if (event.shiftKey && active === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && active === last) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', onKeyDown, true);

        return () => document.removeEventListener('keydown', onKeyDown, true);
    }, [model.close]);

    const openResult = (result: AppSearchResult): void => {
        model.close();
        void navigate(result.destination);
    };

    const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>): void => {
        if (event.nativeEvent.isComposing) return;

        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (!showList) return;
            event.preventDefault();
            setActiveIndex((current) => {
                if (event.key === 'ArrowDown') return current < 0 ? 0 : (current + 1) % count;

                return current < 0 || current >= count ? count - 1 : (current - 1 + count) % count;
            });

            return;
        }

        if (event.key === 'Enter' && showList) {
            const result = activeResult ?? results[0];
            if (result === undefined) return;
            event.preventDefault();
            openResult(result);
        }
    };

    const clear = (): void => {
        field.setValue('');
        inputRef.current?.focus();
    };

    const hasText = value !== '';

    return (
        <Portal>
            <div
                data-plasma-search-overlay=''
                className='fixed inset-0 z-50 flex overflow-y-auto bg-black/60 p-md sm:p-lg'
            >
                <button
                    type='button'
                    tabIndex={-1}
                    aria-hidden='true'
                    data-plasma-search-backdrop=''
                    className='absolute inset-0 cursor-default'
                    onClick={() => model.close()}
                />
                <div
                    ref={dialogRef}
                    id={dialogId}
                    role='dialog'
                    aria-modal='true'
                    aria-labelledby={titleId}
                    aria-describedby={helpId}
                    tabIndex={-1}
                    data-plasma-search-dialog=''
                    className='relative z-10 m-auto flex w-full max-w-[580px] flex-col overflow-hidden rounded-lg border border-light-outline bg-light-surface-container text-light-on-surface outline-none dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface'
                >
                    <div className='flex items-center justify-between gap-md px-lg pt-lg pb-md'>
                        <div className='flex min-w-0 items-center gap-sm'>
                            <TextSearch
                                aria-hidden='true'
                                focusable='false'
                                size='1em'
                                className='shrink-0 text-title-md text-light-primary dark:text-dark-primary'
                            />
                            <h2
                                id={titleId}
                                className='truncate font-title text-title-md font-semibold text-light-on-surface dark:text-dark-on-surface'
                            >
                                {t('title')}
                            </h2>
                            {searched && (
                                <span
                                    aria-live='polite'
                                    className='shrink-0 rounded-full border border-light-outline bg-light-surface-container-high px-sm py-0.5 font-mono text-mono-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant'
                                >
                                    {count === 1 ? t('result_one', { count }) : t('result_many', { count })}
                                </span>
                            )}
                        </div>
                        <button
                            type='button'
                            aria-label={t('close_label')}
                            className={`${ICON_ACTION} h-8 w-8`}
                            onClick={model.close}
                        >
                            <Icon name='close' className='text-title-md' />
                        </button>
                    </div>

                    <div className='flex flex-col gap-xs px-lg pb-md'>
                        <label
                            htmlFor={inputId}
                            className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        >
                            {t('term_label')}
                        </label>
                        <div
                            data-plasma-search-field=''
                            className='flex items-center gap-sm rounded border border-light-outline bg-light-surface px-md py-sm transition-colors focus-within:border-light-primary dark:border-dark-outline dark:bg-dark-surface dark:focus-within:border-dark-primary'
                        >
                            <Icon
                                name='search'
                                className='shrink-0 text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            />
                            <input
                                {...field.fieldProps}
                                ref={inputRef}
                                id={inputId}
                                type='text'
                                role='combobox'
                                autoComplete='off'
                                placeholder={t('placeholder')}
                                aria-invalid={field.error !== null ? true : undefined}
                                aria-describedby={helpId}
                                aria-expanded={showList}
                                aria-controls={showList ? listId : undefined}
                                aria-autocomplete='list'
                                aria-activedescendant={activeOptionId}
                                aria-haspopup='listbox'
                                onKeyDown={handleInputKeyDown}
                                className='w-full min-w-0 border-0 bg-transparent p-0 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:outline-none focus:ring-0 dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant/60'
                            />
                            {hasText && (
                                <button
                                    type='button'
                                    aria-label={t('clear_search')}
                                    className={`${ICON_ACTION} h-6 w-6`}
                                    onClick={clear}
                                >
                                    <Icon name='close' className='text-body-md' />
                                </button>
                            )}
                        </div>
                        <p
                            id={helpId}
                            className={
                                field.error !== null
                                    ? 'font-body text-body-sm text-light-error dark:text-dark-error'
                                    : 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            }
                        >
                            {field.error ?? t('help', { port: `:${t('port_word')}` })}
                        </p>
                    </div>

                    {showBody && (
                        <div className='px-lg pb-lg'>
                            {error !== null && (
                                <div
                                    role='alert'
                                    className='flex items-start gap-sm rounded border border-light-error/40 bg-light-error/10 px-md py-lg text-body-sm text-light-error dark:border-dark-error/40 dark:bg-dark-error/10 dark:text-dark-error'
                                >
                                    <Icon name='warning' className='mt-0.5 shrink-0 text-title-md' />
                                    <p className='min-w-0 break-words'>{error}</p>
                                </div>
                            )}

                            {showLoading && (
                                <div
                                    role='status'
                                    className='flex items-center justify-center gap-sm py-xl text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                >
                                    <LoaderCircle
                                        aria-hidden='true'
                                        focusable='false'
                                        size='1em'
                                        className='animate-spin text-title-md'
                                    />
                                    <span>{t('searching')}</span>
                                </div>
                            )}

                            {showList && (
                                <div
                                    id={listId}
                                    role='listbox'
                                    aria-label={t('results_label')}
                                    className='flex max-h-[348px] flex-col gap-sm overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-light-outline dark:[&::-webkit-scrollbar-thumb]:bg-dark-outline'
                                >
                                    {results.map((result, index) => (
                                        <SearchResultRow
                                            key={result.uuid}
                                            result={result}
                                            id={optionId(index)}
                                            active={index === activeIndex}
                                            onActivate={() => setActiveIndex(index)}
                                            onClose={model.close}
                                        />
                                    ))}
                                </div>
                            )}

                            {showEmpty && (
                                <div
                                    role='status'
                                    className='flex flex-col items-center justify-center gap-xs rounded border border-light-outline/60 bg-light-surface/50 px-md py-xl text-center dark:border-dark-outline/60 dark:bg-dark-surface/50'
                                >
                                    <SearchX
                                        aria-hidden='true'
                                        focusable='false'
                                        size='1em'
                                        className='text-headline-md text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                    />
                                    <p className='font-title text-body-md font-medium text-light-on-surface dark:text-dark-on-surface'>
                                        {t('empty_title')}
                                    </p>
                                    <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                        {t('empty_description')}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    <div className='flex items-center justify-between gap-md border-t border-light-outline bg-light-surface/60 px-lg py-sm text-label-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface/60 dark:text-dark-on-surface-variant'>
                        <div className='flex items-center gap-md'>
                            <Hint keycap='↑↓' label={t('navigate')} />
                            <Hint keycap='↵' label={t('open_console')} />
                        </div>
                        <Hint keycap='ESC' label={t('close_hint')} />
                    </div>
                </div>
            </div>
        </Portal>
    );
}
