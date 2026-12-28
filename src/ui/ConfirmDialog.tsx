import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Dialog, Input, Label } from '@pterodactyl/sdk';
import { CopyButton } from './CopyButton';
import { useAutoFocus } from './focus';

export type ConfirmTone = 'danger' | 'warning' | 'info';

export interface ConfirmDialogProps {
    readonly open: boolean;
    readonly onClose: () => void;
    /** Names the object: "Reinstall Survival?". */
    readonly title: string;
    /** The consequence, in one sentence. */
    readonly description?: ReactNode;
    readonly confirmLabel: string;
    readonly cancelLabel?: string;
    readonly tone?: ConfirmTone;
    /** While the action runs: both buttons disabled, a spinner on confirm, close requests ignored. */
    readonly pending?: boolean;
    readonly onConfirm: () => void;
    /**
     * Typed confirmation for irreversible actions (reinstall, permanent deletion): the confirm button
     * stays disabled until the input equals this text exactly, case included. Never pre-filled.
     */
    readonly requiredText?: string;
    /**
     * Replaces the default exact match for `requiredText` when more than one answer confirms, such
     * as a database's full name or its short name. Never pre-filled either.
     */
    readonly matchesRequiredText?: (typed: string, required: string) => boolean;
    /** Names `requiredText` in the copy button and the label: "server name". */
    readonly requiredTextLabel?: string;
    /** Localized label content replacing the default English "Type X to confirm" (include the value). */
    readonly requiredTextPrompt?: ReactNode;
    /** Localized copy-button strings for the value next to the typed-confirm input. */
    readonly copyButton?: {
        readonly ariaLabel: string;
        readonly copiedMessage: string;
        readonly failedMessage: string;
    };
    readonly children?: ReactNode;
}

/** Exact, case-sensitive and untrimmed: "survival" or "Survival " do not confirm "Survival". */
export function confirmationMatches(typed: string, required: string): boolean {
    return typed === required;
}

const confirmColor = { danger: 'red', warning: 'orange', info: 'primary' } as const;

/**
 * A confirmation built on the SDK Dialog (an interactive primitive we only skin). Enter submits only
 * when confirming is allowed; Escape and Cancel close it unless an action is pending.
 */
export function ConfirmDialog({
    open,
    onClose,
    title,
    description,
    confirmLabel,
    cancelLabel = 'Cancel',
    tone = 'danger',
    pending = false,
    onConfirm,
    requiredText,
    matchesRequiredText,
    requiredTextLabel = 'confirmation text',
    requiredTextPrompt,
    copyButton,
    children,
}: ConfirmDialogProps) {
    const inputId = useId();
    const formId = useId();
    useAutoFocus(inputId);
    const [typed, setTyped] = useState('');

    // A reopened dialog starts empty: a confirmation is typed for each action.
    useEffect(() => {
        if (!open) setTyped('');
    }, [open]);

    const typedMatches =
        requiredText === undefined || (matchesRequiredText ?? confirmationMatches)(typed, requiredText);
    const confirmable = !pending && typedMatches;

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (confirmable) onConfirm();
    };

    const close = () => {
        if (!pending) onClose();
    };

    return (
        <Dialog
            open={open}
            onClose={close}
            title={title}
            description={description}
            preventExternalClose={pending}
            hideCloseIcon={pending}
        >
            <Dialog.Icon type={tone} />
            {/* The footer must be a direct child of Dialog, so its submit button joins the form by id. */}
            <form id={formId} onSubmit={submit} className='plasma-confirm flex flex-col gap-4'>
                {children}
                {requiredText !== undefined && (
                    <div className='flex flex-col gap-2'>
                        <Label htmlFor={inputId}>
                            {requiredTextPrompt ?? (
                                <>
                                    Type <span className='plasma-code-chip font-mono'>{requiredText}</span> to confirm
                                </>
                            )}
                        </Label>
                        <div className='flex items-center gap-2'>
                            <Input
                                id={inputId}
                                value={typed}
                                onChange={(event) => setTyped(event.currentTarget.value)}
                                autoComplete='off'
                                spellCheck={false}
                                disabled={pending}
                                className='font-mono'
                            />
                            <CopyButton
                                text={requiredText}
                                label={requiredTextLabel}
                                {...(copyButton === undefined ? {} : copyButton)}
                            />
                        </div>
                    </div>
                )}
            </form>
            <Dialog.Footer>
                <Button.Text type='button' onClick={close} disabled={pending}>
                    {cancelLabel}
                </Button.Text>
                <Button
                    type='submit'
                    form={formId}
                    color={confirmColor[tone]}
                    disabled={!confirmable}
                    isLoading={pending}
                >
                    {confirmLabel}
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
}
