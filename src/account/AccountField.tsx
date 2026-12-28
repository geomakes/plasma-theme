import { useId, useState, type ReactNode } from 'react';
import { useAutoFocus } from '../ui/focus';
import { RotateCcwKey } from 'lucide-react';
import { generateSecurePassword } from '@pterodactyl/sdk';
import type { FieldModel } from '@pterodactyl/sdk';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { CopyButton } from '../ui/CopyButton';
import { errorTextClass, hintTextClass, inputClass, labelClass, textareaClass } from './styles';
import { cn } from '../ui/cn';

export interface AccountFieldProps {
    /** An engine field: its `fieldProps` (name, type, autocomplete, value, handlers) go onto the input as delivered. */
    readonly field: FieldModel;
    readonly label: string;
    /** Helper text below the input; the field's validation error replaces it. */
    readonly description?: ReactNode | undefined;
    readonly placeholder?: string | undefined;
    /** Codes, keys and secrets read best in the monospace face. */
    readonly mono?: boolean | undefined;
    /** Overrides the engine's input type when a screen needs another one. */
    readonly type?: 'text' | 'email' | 'password' | undefined;
    readonly autoFocus?: boolean | undefined;
    readonly className?: string | undefined;
    readonly inputClassName?: string | undefined;
    /** A control drawn inside the input, such as the password reveal and copy buttons. */
    readonly trailing?: ReactNode | undefined;
}

interface HintProps {
    readonly id: string;
    readonly error: string | null;
    readonly description: ReactNode | undefined;
}

function Hint({ id, error, description }: HintProps) {
    if (error !== null) {
        return (
            <p id={id} className={errorTextClass}>
                {error}
            </p>
        );
    }

    if (description === undefined) return null;

    return (
        <p id={id} className={hintTextClass}>
            {description}
        </p>
    );
}

/**
 * The Stitch labelled input for an engine field: label above, the token-styled input and the
 * validation error (or the helper) below, wired with `aria-invalid` and `aria-describedby`.
 */
export function AccountField({
    field,
    label,
    description,
    placeholder,
    mono = false,
    type,
    autoFocus = false,
    className,
    inputClassName,
    trailing,
}: AccountFieldProps) {
    const id = useId();
    const hintId = `${id}-hint`;
    const hasError = field.error !== null;
    const hint = hasError ? field.error : description;
    useAutoFocus(id, autoFocus);

    return (
        <div className={cn('flex min-w-0 flex-col gap-xs', className)} data-plasma-field={field.fieldProps.name}>
            <label htmlFor={id} className={labelClass}>
                {label}
            </label>
            <div className='relative'>
                <input
                    {...field.fieldProps}
                    id={id}
                    type={type ?? field.fieldProps.type}
                    placeholder={placeholder}
                    aria-invalid={hasError || undefined}
                    aria-describedby={hint !== undefined ? hintId : undefined}
                    className={cn(inputClass, mono && 'font-mono tabular-nums', inputClassName)}
                />
                {trailing}
            </div>
            {hint !== undefined && <Hint id={hintId} error={field.error} description={description} />}
        </div>
    );
}

export interface AccountPasswordFieldProps {
    /** The engine's password field; its value and handlers stay the source of truth. */
    readonly field: FieldModel;
    readonly label: string;
    readonly description?: ReactNode | undefined;
    readonly placeholder?: string | undefined;
    /** Receives the generated password so the confirmation field can be filled too, as native does. */
    readonly onGenerate?: (value: string) => void;
    readonly autoFocus?: boolean | undefined;
    readonly className?: string | undefined;
    readonly inputClassName?: string | undefined;
}

/**
 * The Stitch password field, with the native `PasswordInput` controls: generate a secure password
 * (filling the confirmation through `onGenerate`), show or hide the value, and copy the password
 * after it was generated. Typing by hand hides the copy control again.
 */
export function AccountPasswordField({
    field,
    label,
    description,
    placeholder,
    onGenerate,
    autoFocus = false,
    className,
    inputClassName,
}: AccountPasswordFieldProps) {
    const { t } = useT('account');
    const [visible, setVisible] = useState(false);
    const [generated, setGenerated] = useState(false);
    const value = field.fieldProps.value;
    const disabled = field.fieldProps.disabled === true;

    const generate = () => {
        const password = generateSecurePassword();

        field.setValue(password);
        onGenerate?.(password);
        setGenerated(true);
        setVisible(true);
    };

    // Typing clears the generated flag, which is what hides the copy control again.
    const fieldWithChange: FieldModel = {
        ...field,
        fieldProps: {
            ...field.fieldProps,
            onChange: (event) => {
                field.fieldProps.onChange(event);
                setGenerated(false);
            },
        },
    };

    return (
        <AccountField
            field={fieldWithChange}
            label={label}
            description={description}
            placeholder={placeholder}
            type={visible ? 'text' : 'password'}
            autoFocus={autoFocus}
            className={className}
            inputClassName={cn('pr-32', inputClassName)}
            trailing={
                <div className='absolute inset-y-0 right-xs flex items-center'>
                    <button
                        type='button'
                        aria-label={t('password_generate')}
                        title={t('password_generate')}
                        onClick={generate}
                        disabled={disabled}
                        className='plasma-icon-button'
                    >
                        <RotateCcwKey className='size-4' aria-hidden />
                    </button>
                    <button
                        type='button'
                        aria-label={visible ? t('password_hide') : t('password_show')}
                        title={visible ? t('password_hide') : t('password_show')}
                        aria-pressed={visible}
                        onClick={() => setVisible((shown) => !shown)}
                        disabled={disabled || value === ''}
                        className='plasma-icon-button'
                    >
                        <Icon name={visible ? 'visibility_off' : 'visibility'} className='text-title-md' />
                    </button>
                    {generated && (
                        <CopyButton
                            text={value}
                            label={t('password_copy')}
                            ariaLabel={t('password_copy')}
                            copiedMessage={t('password_copied')}
                            failedMessage={t('password_copy_failed')}
                        />
                    )}
                </div>
            }
        />
    );
}

export interface AccountTextAreaProps {
    /** An engine field; its value, change/blur handlers and disabled state go onto the textarea. */
    readonly field: FieldModel;
    readonly label: string;
    readonly description?: ReactNode | undefined;
    readonly placeholder?: string | undefined;
    readonly rows?: number | undefined;
    readonly mono?: boolean | undefined;
    readonly className?: string | undefined;
    readonly inputClassName?: string | undefined;
}

/** The Stitch textarea for an engine field (API key allowed IPs, SSH public key). */
export function AccountTextArea({
    field,
    label,
    description,
    placeholder,
    rows = 4,
    mono = true,
    className,
    inputClassName,
}: AccountTextAreaProps) {
    const id = useId();
    const hintId = `${id}-hint`;
    const hasError = field.error !== null;
    const hint = hasError ? field.error : description;
    const { name, value, onChange, onBlur, disabled } = field.fieldProps;

    return (
        <div className={cn('flex min-w-0 flex-col gap-xs', className)} data-plasma-field={name}>
            <label htmlFor={id} className={labelClass}>
                {label}
            </label>
            <textarea
                id={id}
                name={name}
                value={value}
                onChange={onChange}
                onBlur={onBlur}
                disabled={disabled}
                rows={rows}
                placeholder={placeholder}
                aria-invalid={hasError || undefined}
                aria-describedby={hint !== undefined ? hintId : undefined}
                className={cn(textareaClass, !mono && 'font-body text-body-sm', inputClassName)}
            />
            {hint !== undefined && <Hint id={hintId} error={field.error} description={description} />}
        </div>
    );
}
