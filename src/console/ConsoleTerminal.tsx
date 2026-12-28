import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { SpinnerOverlay } from '@pterodactyl/sdk';
import type { ServerConsoleCommand, ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { usePlasmaSettings } from '../core/themeSettings';
import { Icon } from '../icons';
import { cn } from '../ui/cn';

function onCommandKey(command: ServerConsoleCommand, event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'ArrowUp') {
        // Keeps the cursor at the end of the recalled command.
        event.preventDefault();
        command.previous();
    }
    if (event.key === 'ArrowDown') {
        command.next();
    }
    if (event.key === 'Enter') {
        event.preventDefault();
        command.submit();
    }
}

function HistoryMenu({
    history,
    onSelect,
}: {
    readonly history: readonly string[];
    readonly onSelect: (value: string) => void;
}) {
    const { t } = useT('console');
    const [open, setOpen] = useState(false);
    const wrapper = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!open) return undefined;
        const onPointer = (event: MouseEvent) => {
            if (
                wrapper.current !== null &&
                !wrapper.current.contains(event.target instanceof Node ? event.target : null)
            ) {
                setOpen(false);
            }
        };
        const onKey = (event: globalThis.KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                trigger.current?.focus();
            }
        };
        document.addEventListener('mousedown', onPointer);
        document.addEventListener('keydown', onKey);

        return () => {
            document.removeEventListener('mousedown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return (
        <div className='plasma-terminal-history' ref={wrapper}>
            <button
                ref={trigger}
                type='button'
                className='plasma-terminal-history-trigger'
                aria-label={t('terminal_history')}
                title={t('terminal_history')}
                aria-haspopup='true'
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
            >
                <Icon name='history' className='text-title-md' />
            </button>
            {open && (
                <div className='plasma-terminal-history-panel' role='group' aria-label={t('terminal_history')}>
                    {history.length === 0 ? (
                        <div className='plasma-terminal-history-empty'>
                            <span className='plasma-terminal-history-glyph' aria-hidden='true'>
                                <Icon name='history' className='text-title-md' />
                            </span>
                            <p>{t('terminal_history_empty')}</p>
                            <p>{t('terminal_history_hint')}</p>
                        </div>
                    ) : (
                        <ul className='plasma-terminal-history-list'>
                            {history.map((entry, index) => (
                                <li key={`${index}-${entry}`}>
                                    <button
                                        type='button'
                                        className='plasma-terminal-history-item'
                                        title={entry}
                                        onClick={() => {
                                            onSelect(entry);
                                            setOpen(false);
                                        }}
                                    >
                                        <code>{entry}</code>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}

/**
 * `server.terminal`: the console's terminal engine (`model.Terminal`), its loading and failure
 * states, the scroll-to-bottom control, and the command line with ↑/↓ history and a history menu.
 * The side console renders this same view, so both use the engine's one websocket and terminal.
 * Stitch's Clear/Pop out buttons have no model operation, so they are not drawn (no dead controls).
 */
export default function ConsoleTerminal({ model, className }: ViewProps<'server.terminal'>) {
    const {
        console_font_size: consoleFontSize,
        console_prompt: consolePrompt,
        console_prelude: consolePrelude,
        console_prelude_color: consolePreludeColor,
    } = usePlasmaSettings();
    const { t } = useT('console');
    const { command } = model;
    const input = useRef<HTMLInputElement>(null);
    const state = model.failed ? 'failed' : model.loading ? 'loading' : 'ready';
    const dot = model.failed ? 'bg-dark-error' : model.loading ? 'bg-dark-warning' : 'bg-dark-success';

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        command.submit();
    };

    return (
        <section
            aria-label={t('terminal_region')}
            className={cn(
                'plasma-terminal flex h-full min-h-[420px] min-w-0 flex-col overflow-hidden rounded-md border border-light-outline bg-terminal text-on-terminal dark:border-dark-outline lg:min-h-0',
                className
            )}
            data-plasma-terminal-state={state}
            data-plasma-terminal-readonly={command.allowed ? undefined : 'true'}
        >
            <header className='plasma-terminal-head flex h-10 shrink-0 items-center justify-between gap-md border-b border-dark-outline bg-dark-surface-container/40 px-lg'>
                <div className='flex items-center gap-sm'>
                    <span className={cn('h-2 w-2 rounded-full', dot)} aria-hidden='true' />
                    <h2 className='font-label text-label-md text-on-terminal'>{t('terminal_title')}</h2>
                </div>
            </header>
            <div className='plasma-terminal-surface relative min-h-0 flex-1' aria-busy={model.loading}>
                <SpinnerOverlay visible={model.loading} size='large' />
                <model.Terminal className='plasma-terminal-canvas' />
                {model.scrolledUp && (
                    <button
                        type='button'
                        className='absolute bottom-sm right-sm z-10 inline-flex h-8 w-8 items-center justify-center rounded-sm border border-dark-outline bg-dark-surface-container text-on-terminal transition-colors hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary'
                        aria-label={t('terminal_scroll_bottom')}
                        title={t('terminal_scroll_bottom')}
                        onClick={model.scrollToBottom}
                    >
                        <Icon name='arrow_downward' className='text-title-md' />
                    </button>
                )}
                {model.failed && (
                    <div role='alert' className='plasma-terminal-failed'>
                        <Icon name='warning' className='text-title-md' />
                        <p>{t('terminal_failed')}</p>
                        <button
                            type='button'
                            className='inline-flex h-8 items-center gap-xs rounded-sm border border-dark-outline bg-dark-surface-container px-md font-label text-label-md text-on-terminal transition-colors hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary'
                            onClick={model.retry}
                        >
                            <Icon name='refresh' className='text-body-md' />
                            {t('terminal_retry')}
                        </button>
                    </div>
                )}
            </div>
            {command.allowed && (
                <form
                    className='plasma-terminal-command flex shrink-0 items-center gap-md border-t border-dark-outline bg-dark-surface-container/40 p-sm px-md'
                    onSubmit={submit}
                >
                    <div className='flex h-10 min-w-0 flex-1 items-center gap-sm rounded-sm border border-dark-outline bg-terminal px-md focus-within:border-dark-primary focus-within:ring-1 focus-within:ring-dark-primary'>
                        <span
                            className='max-w-[45%] shrink-0 truncate select-none font-mono text-mono-md text-dark-primary-text'
                            aria-hidden='true'
                            title={consolePrompt}
                        >
                            {consolePrompt.trim() === '' ? '$' : consolePrompt}
                        </span>
                        <input
                            ref={input}
                            type='text'
                            style={{ fontSize: `${consoleFontSize}px` }}
                            className='w-full min-w-0 border-0 bg-transparent p-0 font-mono text-mono-sm text-on-terminal placeholder:text-on-terminal/50 focus:outline-none focus:ring-0'
                            placeholder={t('terminal_placeholder')}
                            aria-label={t('terminal_command')}
                            disabled={command.disabled}
                            value={command.value}
                            onChange={(event) => command.setValue(event.currentTarget.value)}
                            onKeyDown={(event) => onCommandKey(command, event)}
                            autoComplete='off'
                            autoCorrect='off'
                            autoCapitalize='none'
                            spellCheck={false}
                        />
                        {command.value === '' && consolePrelude.trim() !== '' && (
                            <span
                                className='pointer-events-none shrink-0 truncate font-mono text-mono-sm opacity-70'
                                style={{ color: consolePreludeColor }}
                                aria-hidden='true'
                            >
                                {consolePrelude}
                            </span>
                        )}
                        <HistoryMenu
                            history={command.history}
                            onSelect={(value) => {
                                command.setValue(value);
                                input.current?.focus();
                            }}
                        />
                    </div>
                    <button
                        type='submit'
                        disabled={command.disabled}
                        className='inline-flex h-10 shrink-0 items-center justify-center gap-xs rounded-sm bg-light-primary px-xl font-label text-label-lg text-light-on-primary transition-transform duration-state-change ease-state-change hover:opacity-90 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary dark:focus-visible:ring-dark-primary'
                    >
                        <Icon name='send' className='text-title-md' />
                        {t('terminal_send')}
                    </button>
                </form>
            )}
        </section>
    );
}
