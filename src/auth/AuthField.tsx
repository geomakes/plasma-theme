import { useId, type ReactNode } from 'react';
import { useAutoFocus } from '../ui/focus';
import type { FieldModel } from '@pterodactyl/sdk';
import { authInputClass } from './styles';
import { cn } from '../ui/cn';

export interface AuthFieldProps {
    /** An engine field: its `fieldProps` (name, type, autocomplete, value, handlers) go onto the input. */
    readonly field: FieldModel;
    readonly label: string;
    /** Shown at the end of the label row, such as a "Forgot password?" link. */
    readonly labelAction?: ReactNode;
    /** Helper text below the input; a validation error replaces it. */
    readonly description?: ReactNode;
    readonly placeholder?: string;
    readonly autoFocus?: boolean;
    readonly mono?: boolean;
    /** Overrides the engine's input type, e.g. a password revealed as text. */
    readonly type?: 'text' | 'email' | 'password';
    /** Extra classes for the input, e.g. the right padding under a trailing button. */
    readonly inputClassName?: string;
    /** A control inside the input, such as the password reveal. */
    readonly trailing?: ReactNode;
    readonly className?: string;
}

/**
 * The Stitch input field: a label row, the token-styled input and the error (or description) below,
 * wired with `aria-invalid` and `aria-describedby`. It spreads the engine field as delivered.
 */
export function AuthField({
    field,
    label,
    labelAction,
    description,
    placeholder,
    autoFocus = false,
    mono = false,
    type,
    inputClassName,
    trailing,
    className,
}: AuthFieldProps) {
    const id = useId();
    const hintId = `${id}-hint`;
    const hasError = field.error !== null;
    const hint = hasError ? field.error : description;
    useAutoFocus(id, autoFocus);

    return (
        <div className={cn('flex flex-col gap-xs', className)} data-plasma-field={field.fieldProps.name}>
            <div className='flex items-center justify-between gap-sm'>
                <label
                    htmlFor={id}
                    className='font-label text-label-md text-light-on-surface dark:text-dark-on-surface'
                >
                    {label}
                </label>
                {labelAction}
            </div>
            <div className='relative flex items-center'>
                <input
                    {...field.fieldProps}
                    id={id}
                    type={type ?? field.fieldProps.type}
                    placeholder={placeholder}
                    aria-invalid={hasError || undefined}
                    aria-describedby={hint ? hintId : undefined}
                    className={cn(authInputClass, mono && 'font-mono tabular-nums', inputClassName)}
                />
                {trailing}
            </div>
            {hint && (
                <p
                    id={hintId}
                    className={cn(
                        'font-body text-body-sm',
                        hasError
                            ? 'text-light-error dark:text-dark-error'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    )}
                >
                    {hint}
                </p>
            )}
        </div>
    );
}
