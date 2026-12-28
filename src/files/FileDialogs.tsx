import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Dialog } from '@pterodactyl/sdk';
import type { FileManagerModel } from '@pterodactyl/sdk/theme';
import { useT, type Translate } from '../i18n';
import { ConfirmDialog, type ConfirmTone } from '../ui/ConfirmDialog';
import type { FileBrowserValue, FileDialogState } from './FileBrowserContext';
import { PERMANENT_DELETE_TOKEN } from './FileBrowserContext';
import { chmodModeProblem, moveTargetProblem, nameProblem } from './fileBrowser';
import { useAutoFocus } from '../ui/focus';

const DIALOG_INPUT =
    'w-full h-10 px-md rounded-sm bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary';
const DIALOG_INPUT_INVALID =
    'border-light-error dark:border-dark-error focus:border-light-error dark:focus:border-dark-error focus:ring-light-error dark:focus:ring-dark-error';
const DIALOG_LABEL = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface';
const DIALOG_HINT = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
const DIALOG_ERROR = 'font-body text-body-sm text-light-error dark:text-dark-primary-text';
const DIALOG_CANCEL_BUTTON =
    'h-9 px-md rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container-high/50 dark:bg-dark-surface-container-high/50 hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors duration-state-change ease-state-change disabled:opacity-50';
const DIALOG_SUBMIT_BUTTON =
    'h-9 px-md rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-md transition-opacity disabled:opacity-50';

function messageOf(cause: unknown, fallback: string): string {
    return cause instanceof Error && cause.message !== '' ? cause.message : fallback;
}

function NameList({ names }: { readonly names: readonly string[] }) {
    const { t } = useT('files');
    const shown = names.slice(0, 15);
    const rest = names.length - shown.length;

    return (
        <ul className='m-0 flex list-disc flex-col gap-1 pl-5 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
            {shown.map((name) => (
                <li key={name} className='break-all'>
                    {name}
                </li>
            ))}
            {rest > 0 && <li>{t('and_more', { count: rest })}</li>}
        </ul>
    );
}

/** The typed-confirmation prompt in the reader's language, with the token styled like the input value. */
function typedPrompt(t: Translate, requiredText: string): ReactNode {
    return (
        <>
            {t('typed_prompt_prefix')} <span className='plasma-code-chip font-mono'>{requiredText}</span>{' '}
            {t('typed_prompt_suffix')}
        </>
    );
}

function copyButton(t: Translate) {
    return {
        ariaLabel: t('typed_copy_aria'),
        copiedMessage: t('typed_copied'),
        failedMessage: t('typed_copy_failed'),
    };
}

interface NewFolderDialogProps {
    readonly model: FileManagerModel;
    readonly browser: FileBrowserValue;
}

/** Creates a folder in the current directory; the panel reports success and the dialog closes. */
function NewFolderDialog({ model, browser }: NewFolderDialogProps) {
    const { t } = useT('files');
    const inputId = useId();
    const formId = useId();
    useAutoFocus(inputId);
    const [name, setName] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    useEffect(() => {
        if (browser.dialog?.kind !== 'new-folder') return;
        setName('');
        setError(null);
        setPending(false);
    }, [browser.dialog]);

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (pending) return;

        const problem = nameProblem(name);
        if (problem !== null) {
            setError(problem === 'required' ? t('name_required') : t('name_invalid'));
            return;
        }

        setPending(true);
        setError(null);
        void browser.createFolder(name.trim()).catch((cause: unknown) => {
            setPending(false);
            setError(messageOf(cause, t('create_folder_failed')));
        });
    };

    const preview =
        name.trim() === '' || nameProblem(name) !== null
            ? null
            : `/home/container/${model.resolve(name.trim()).replace(/^\/+/, '')}`;

    return (
        <Dialog
            open
            onClose={() => {
                if (!pending) browser.closeDialog();
            }}
            title={t('new_folder_title')}
            description={t('new_folder_description')}
            preventExternalClose={pending}
            hideCloseIcon={pending}
        >
            <form id={formId} onSubmit={submit} className='flex flex-col gap-md' noValidate>
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={inputId} className={DIALOG_LABEL}>
                        {t('name_label')}
                    </label>
                    <input
                        id={inputId}
                        type='text'
                        value={name}
                        autoComplete='off'
                        spellCheck={false}
                        disabled={pending}
                        placeholder={t('folder_name_placeholder')}
                        aria-invalid={error !== null}
                        aria-describedby={error !== null ? `${inputId}-error` : undefined}
                        onChange={(event) => {
                            setName(event.currentTarget.value);
                            setError(null);
                        }}
                        className={`${DIALOG_INPUT}${error !== null ? ` ${DIALOG_INPUT_INVALID}` : ''}`}
                    />
                    {preview !== null && (
                        <p className={DIALOG_HINT}>
                            {t('folder_location')} <code className='plasma-code-chip font-mono'>{preview}</code>
                        </p>
                    )}
                    {error !== null && (
                        <p id={`${inputId}-error`} role='alert' className={DIALOG_ERROR}>
                            {error}
                        </p>
                    )}
                </div>
            </form>
            <Dialog.Footer>
                <button
                    type='button'
                    disabled={pending}
                    onClick={() => browser.closeDialog()}
                    className={DIALOG_CANCEL_BUTTON}
                >
                    {t('cancel')}
                </button>
                <button
                    type='submit'
                    form={formId}
                    disabled={pending}
                    aria-busy={pending || undefined}
                    className={DIALOG_SUBMIT_BUTTON}
                >
                    {t('create')}
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}

interface RenameDialogProps {
    readonly browser: FileBrowserValue;
    readonly original: string;
}

function RenameDialog({ browser, original }: RenameDialogProps) {
    const { t } = useT('files');
    const inputId = useId();
    const formId = useId();
    useAutoFocus(inputId);
    const [name, setName] = useState(original);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (pending) return;

        const problem = nameProblem(name);
        if (problem !== null) {
            setError(problem === 'required' ? t('name_required') : t('name_invalid'));
            return;
        }

        const next = name.trim();
        if (next === original) {
            browser.closeDialog();
            return;
        }

        setPending(true);
        setError(null);
        void browser.renameEntry(original, next).catch((cause: unknown) => {
            setPending(false);
            setError(messageOf(cause, t('rename_failed')));
        });
    };

    return (
        <Dialog
            open
            onClose={() => {
                if (!pending) browser.closeDialog();
            }}
            title={t('rename_title', { name: original })}
            description={t('rename_description', { name: original })}
            preventExternalClose={pending}
            hideCloseIcon={pending}
        >
            <form id={formId} onSubmit={submit} className='flex flex-col gap-md' noValidate>
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={inputId} className={DIALOG_LABEL}>
                        {t('new_name_label')}
                    </label>
                    <input
                        id={inputId}
                        type='text'
                        value={name}
                        autoComplete='off'
                        spellCheck={false}
                        disabled={pending}
                        onFocus={(event) => event.currentTarget.select()}
                        aria-invalid={error !== null}
                        aria-describedby={error !== null ? `${inputId}-error` : undefined}
                        onChange={(event) => {
                            setName(event.currentTarget.value);
                            setError(null);
                        }}
                        className={`${DIALOG_INPUT} font-mono${error !== null ? ` ${DIALOG_INPUT_INVALID}` : ''}`}
                    />
                    {error !== null && (
                        <p id={`${inputId}-error`} role='alert' className={DIALOG_ERROR}>
                            {error}
                        </p>
                    )}
                </div>
            </form>
            <Dialog.Footer>
                <button
                    type='button'
                    disabled={pending}
                    onClick={() => browser.closeDialog()}
                    className={DIALOG_CANCEL_BUTTON}
                >
                    {t('cancel')}
                </button>
                <button
                    type='submit'
                    form={formId}
                    disabled={pending}
                    aria-busy={pending || undefined}
                    className={DIALOG_SUBMIT_BUTTON}
                >
                    {t('rename_action')}
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}

interface MoveDialogProps {
    readonly model: FileManagerModel;
    readonly browser: FileBrowserValue;
    readonly names: readonly string[];
}

/** Moves one item to a new relative path, or several items into a destination folder. */
function MoveDialog({ model, browser, names }: MoveDialogProps) {
    const { t } = useT('files');
    const inputId = useId();
    const formId = useId();
    useAutoFocus(inputId);
    const multiple = names.length > 1;
    const [target, setTarget] = useState(multiple ? '' : (names[0] ?? ''));
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const problem = moveTargetProblem(target);
    const preview =
        target.trim() === '' || problem !== null
            ? null
            : `/home/container/${model.resolve(target.trim()).replace(/^\/+/, '')}`;

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (pending) return;

        if (problem !== null) {
            setError(problem === 'required' ? t('move_required') : t('move_invalid'));
            return;
        }

        const next = target.trim();
        if (!multiple && next === (names[0] ?? '')) {
            browser.closeDialog();
            return;
        }

        setPending(true);
        setError(null);
        void browser.moveEntries(names, next).catch((cause: unknown) => {
            setPending(false);
            setError(messageOf(cause, t('move_failed')));
        });
    };

    return (
        <Dialog
            open
            onClose={() => {
                if (!pending) browser.closeDialog();
            }}
            title={multiple ? t('move_title_many', { count: names.length }) : t('move_title', { name: names[0] ?? '' })}
            description={multiple ? t('move_description_many') : t('move_description')}
            preventExternalClose={pending}
            hideCloseIcon={pending}
        >
            <form id={formId} onSubmit={submit} className='flex flex-col gap-md' noValidate>
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={inputId} className={DIALOG_LABEL}>
                        {multiple ? t('move_destination_label_many') : t('move_destination_label')}
                    </label>
                    <input
                        id={inputId}
                        type='text'
                        value={target}
                        autoComplete='off'
                        spellCheck={false}
                        disabled={pending}
                        placeholder={
                            multiple ? t('move_destination_placeholder_many') : t('move_destination_placeholder')
                        }
                        aria-invalid={error !== null}
                        aria-describedby={error !== null ? `${inputId}-error` : undefined}
                        onFocus={(event) => event.currentTarget.select()}
                        onChange={(event) => {
                            setTarget(event.currentTarget.value);
                            setError(null);
                        }}
                        className={`${DIALOG_INPUT} font-mono${error !== null ? ` ${DIALOG_INPUT_INVALID}` : ''}`}
                    />
                    {preview !== null && (
                        <p className={DIALOG_HINT}>
                            {t('move_preview_label')} <code className='plasma-code-chip font-mono'>{preview}</code>
                        </p>
                    )}
                    {error !== null && (
                        <p id={`${inputId}-error`} role='alert' className={DIALOG_ERROR}>
                            {error}
                        </p>
                    )}
                </div>
            </form>
            <Dialog.Footer>
                <button
                    type='button'
                    disabled={pending}
                    onClick={() => browser.closeDialog()}
                    className={DIALOG_CANCEL_BUTTON}
                >
                    {t('cancel')}
                </button>
                <button
                    type='submit'
                    form={formId}
                    disabled={pending}
                    aria-busy={pending || undefined}
                    className={DIALOG_SUBMIT_BUTTON}
                >
                    {t('move_action')}
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}

interface ChmodDialogProps {
    readonly model: FileManagerModel;
    readonly browser: FileBrowserValue;
    readonly names: readonly string[];
}

/** Changes the octal permission mode of one entry or every selected entry. */
function ChmodDialog({ model, browser, names }: ChmodDialogProps) {
    const { t } = useT('files');
    const inputId = useId();
    const formId = useId();
    useAutoFocus(inputId);
    const multiple = names.length > 1;
    const currentMode = multiple
        ? ''
        : (model.entries.find((candidate) => candidate.name === names[0])?.modeBits ?? '');
    const [mode, setMode] = useState(currentMode);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const problem = chmodModeProblem(mode);

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (pending) return;

        if (problem !== null) {
            setError(problem === 'required' ? t('chmod_required') : t('chmod_invalid'));
            return;
        }

        const next = mode.trim();
        setPending(true);
        setError(null);
        void browser.chmodEntries(names.map((file) => ({ file, mode: next }))).catch((cause: unknown) => {
            setPending(false);
            setError(messageOf(cause, t('chmod_failed')));
        });
    };

    return (
        <Dialog
            open
            onClose={() => {
                if (!pending) browser.closeDialog();
            }}
            title={
                multiple ? t('chmod_title_many', { count: names.length }) : t('chmod_title', { name: names[0] ?? '' })
            }
            description={t('chmod_description')}
            preventExternalClose={pending}
            hideCloseIcon={pending}
        >
            <form id={formId} onSubmit={submit} className='flex flex-col gap-md' noValidate>
                <div className='flex flex-col gap-xs'>
                    <label htmlFor={inputId} className={DIALOG_LABEL}>
                        {t('chmod_mode_label')}
                    </label>
                    <input
                        id={inputId}
                        type='text'
                        inputMode='numeric'
                        value={mode}
                        autoComplete='off'
                        spellCheck={false}
                        maxLength={4}
                        disabled={pending}
                        aria-invalid={error !== null}
                        aria-describedby={error !== null ? `${inputId}-error` : undefined}
                        onFocus={(event) => event.currentTarget.select()}
                        onChange={(event) => {
                            setMode(event.currentTarget.value);
                            setError(null);
                        }}
                        className={`${DIALOG_INPUT} font-mono${error !== null ? ` ${DIALOG_INPUT_INVALID}` : ''}`}
                    />
                    {!multiple && currentMode !== '' && (
                        <p className={DIALOG_HINT}>{t('chmod_current_mode', { mode: currentMode })}</p>
                    )}
                    {error !== null && (
                        <p id={`${inputId}-error`} role='alert' className={DIALOG_ERROR}>
                            {error}
                        </p>
                    )}
                </div>
            </form>
            <Dialog.Footer>
                <button
                    type='button'
                    disabled={pending}
                    onClick={() => browser.closeDialog()}
                    className={DIALOG_CANCEL_BUTTON}
                >
                    {t('cancel')}
                </button>
                <button
                    type='submit'
                    form={formId}
                    disabled={pending}
                    aria-busy={pending || undefined}
                    className={DIALOG_SUBMIT_BUTTON}
                >
                    {t('chmod_submit')}
                </button>
            </Dialog.Footer>
        </Dialog>
    );
}

interface ConfirmActionProps {
    readonly browser: FileBrowserValue;
    readonly title: string;
    readonly description: string;
    readonly confirmLabel: string;
    readonly tone: ConfirmTone;
    readonly requiredText?: string;
    readonly children?: ReactNode;
    readonly run: () => Promise<void>;
}

/** A confirmation on the shared typed-confirm dialog; keeps failures visible inside the dialog. */
function ConfirmAction({
    browser,
    title,
    description,
    confirmLabel,
    tone,
    requiredText,
    children,
    run,
}: ConfirmActionProps) {
    const { t } = useT('files');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const confirm = () => {
        if (pending) return;
        setPending(true);
        setError(null);
        void run().then(
            () => setPending(false),
            (cause: unknown) => {
                setPending(false);
                setError(messageOf(cause, t('action_failed')));
            }
        );
    };

    return (
        <ConfirmDialog
            open
            onClose={browser.closeDialog}
            title={title}
            description={description}
            confirmLabel={confirmLabel}
            cancelLabel={t('cancel')}
            tone={tone}
            pending={pending}
            onConfirm={confirm}
            {...(requiredText === undefined
                ? {}
                : {
                      requiredText,
                      requiredTextLabel: t('typed_token_label'),
                      requiredTextPrompt: typedPrompt(t, requiredText),
                      copyButton: copyButton(t),
                  })}
        >
            {children}
            {error !== null && (
                <p role='alert' className={DIALOG_ERROR}>
                    {error}
                </p>
            )}
        </ConfirmDialog>
    );
}

interface ConfirmDialogBodyProps {
    readonly browser: FileBrowserValue;
    readonly dialog: Exclude<
        FileDialogState,
        | { readonly kind: 'new-folder' }
        | { readonly kind: 'rename' }
        | { readonly kind: 'move' }
        | { readonly kind: 'chmod' }
        | null
    >;
}

function ConfirmDialogBody({ browser, dialog }: ConfirmDialogBodyProps) {
    const { t } = useT('files');
    const { names } = dialog;

    if (dialog.kind === 'trash') {
        return (
            <ConfirmAction
                browser={browser}
                title={t('move_to_trash_question')}
                description={
                    names.length === 1 && names[0] !== undefined
                        ? t('move_to_trash_single', { name: names[0] })
                        : t('move_to_trash_many', { count: names.length })
                }
                confirmLabel={t('move_to_trash')}
                tone='warning'
                run={() => browser.trashNames(names)}
            >
                <NameList names={names} />
            </ConfirmAction>
        );
    }

    if (dialog.kind === 'delete') {
        const typed = names.length === 1 && names[0] !== undefined ? names[0] : PERMANENT_DELETE_TOKEN;

        return (
            <ConfirmAction
                browser={browser}
                title={t('delete_title')}
                description={
                    names.length === 1 && names[0] !== undefined
                        ? t('delete_single', { name: names[0] })
                        : t('delete_many', { count: names.length })
                }
                confirmLabel={t('delete_permanently')}
                tone='danger'
                requiredText={typed}
                run={() => browser.deleteNames(names)}
            >
                <NameList names={names} />
            </ConfirmAction>
        );
    }

    if (dialog.kind === 'trash-delete') {
        const typed = names.length === 1 && names[0] !== undefined ? names[0] : PERMANENT_DELETE_TOKEN;

        return (
            <ConfirmAction
                browser={browser}
                title={t('trash_delete_confirm_title')}
                description={
                    names.length === 1 && names[0] !== undefined
                        ? t('trash_delete_confirm_description', { name: names[0] })
                        : t('delete_many', { count: names.length })
                }
                confirmLabel={t('delete_permanently')}
                tone='danger'
                requiredText={typed}
                run={() => browser.deleteTrashNames(names, false)}
            >
                <NameList names={names} />
            </ConfirmAction>
        );
    }

    return (
        <ConfirmAction
            browser={browser}
            title={t('trash_empty_confirm_title')}
            description={t('trash_empty_confirm_description', { count: names.length })}
            confirmLabel={t('trash_empty_action')}
            tone='danger'
            // Emptying is always the bulk action: one literal token regardless of how many items remain.
            requiredText={PERMANENT_DELETE_TOKEN}
            run={() => browser.deleteTrashNames(names, true)}
        >
            <NameList names={names} />
        </ConfirmAction>
    );
}

/** Renders the browser's open dialog: create, rename, move and chmod forms, and the three confirmations. */
export function FileDialogs({
    model,
    browser,
}: {
    readonly model: FileManagerModel;
    readonly browser: FileBrowserValue;
}) {
    const { dialog } = browser;
    if (dialog === null) return null;

    if (dialog.kind === 'new-folder') return <NewFolderDialog model={model} browser={browser} />;
    if (dialog.kind === 'rename') return <RenameDialog browser={browser} original={dialog.name} />;
    if (dialog.kind === 'move') return <MoveDialog model={model} browser={browser} names={dialog.names} />;
    if (dialog.kind === 'chmod') return <ChmodDialog model={model} browser={browser} names={dialog.names} />;

    return <ConfirmDialogBody browser={browser} dialog={dialog} />;
}
