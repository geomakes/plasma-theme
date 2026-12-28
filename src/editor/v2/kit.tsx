import { useState, type ComponentType, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronUp, CircleAlert, GripVertical, LoaderCircle, RotateCcw } from 'lucide-react';
import { fieldElementId } from '../editorModel';
import { cn } from '../../ui/cn';

/*
 * The Stitch-styled controls of the Theme Editor screens: hairline cards, label rows with a
 * check toggle, text/select/number/colour fields and segmented controls. Every field wrapper
 * carries `fieldElementId(key)` so the settings search can jump to and focus it.
 */

/** Joins class names as they are, without resolving conflicts between them (`cn` does). */
export function cx(...classes: (string | false | undefined | null)[]): string {
    return classes.filter(Boolean).join(' ');
}

const CARD =
    'rounded-md border border-light-outline bg-light-surface-container dark:border-dark-outline dark:bg-dark-surface-container';
const INPUT =
    'h-9 w-full rounded-sm border border-light-outline bg-light-surface px-sm font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:border-dark-primary dark:focus:ring-dark-primary';

export function EditorCard({
    children,
    className,
    title,
    hint,
    action,
}: {
    readonly children?: ReactNode;
    readonly className?: string;
    readonly title?: string;
    readonly hint?: string;
    readonly action?: ReactNode;
}) {
    return (
        <section className={cn(CARD, 'flex flex-col gap-sm p-md', className)}>
            {(title !== undefined || action !== undefined) && (
                <div className='flex items-center justify-between gap-sm'>
                    <div className='flex min-w-0 flex-col'>
                        {title !== undefined && (
                            <h2 className='font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                                {title}
                            </h2>
                        )}
                        {hint !== undefined && (
                            <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                {hint}
                            </p>
                        )}
                    </div>
                    {action}
                </div>
            )}
            {children}
        </section>
    );
}

export function FieldWrap({
    fieldKey,
    label,
    help,
    children,
    inline = false,
}: {
    readonly fieldKey?: string;
    readonly label: string;
    readonly help?: string | undefined;
    readonly children: ReactNode;
    readonly inline?: boolean;
}) {
    const id = fieldKey !== undefined ? fieldElementId(fieldKey) : undefined;

    if (inline) {
        return (
            <div
                id={id}
                className='flex items-center justify-between gap-sm rounded-sm border border-light-outline bg-light-surface px-sm py-xs dark:border-dark-outline dark:bg-dark-surface'
            >
                <div className='flex min-w-0 flex-col'>
                    <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                        {label}
                    </span>
                    {help !== undefined && (
                        <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {help}
                        </span>
                    )}
                </div>
                {children}
            </div>
        );
    }

    return (
        <div id={id} className='flex flex-col gap-xs'>
            <label
                className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'
                htmlFor={id !== undefined ? `${id}-control` : undefined}
            >
                {label}
            </label>
            {children}
            {help !== undefined && (
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {help}
                </p>
            )}
        </div>
    );
}

export function TextSetting({
    fieldKey,
    label,
    help,
    value,
    onChange,
    placeholder,
    type = 'text',
    maxLength,
}: {
    readonly fieldKey: string;
    readonly label: string;
    readonly help?: string | undefined;
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly placeholder?: string;
    readonly type?: 'text' | 'url' | 'password';
    readonly maxLength?: number;
}) {
    return (
        <FieldWrap fieldKey={fieldKey} label={label} help={help}>
            <input
                id={`${fieldElementId(fieldKey)}-control`}
                type={type}
                className={INPUT}
                value={value}
                placeholder={placeholder}
                maxLength={maxLength}
                autoComplete='off'
                onChange={(event) => onChange(event.currentTarget.value)}
            />
        </FieldWrap>
    );
}

export function TextAreaSetting({
    fieldKey,
    label,
    help,
    value,
    onChange,
    rows = 4,
    placeholder,
}: {
    readonly fieldKey: string;
    readonly label: string;
    readonly help?: string | undefined;
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly rows?: number;
    readonly placeholder?: string;
}) {
    return (
        <FieldWrap fieldKey={fieldKey} label={label} help={help}>
            <textarea
                id={`${fieldElementId(fieldKey)}-control`}
                rows={rows}
                className={cn(INPUT, 'h-auto py-xs font-mono text-mono-sm')}
                value={value}
                placeholder={placeholder}
                onChange={(event) => onChange(event.currentTarget.value)}
            />
        </FieldWrap>
    );
}

/** The Stitch toggle row: label + help on the left, a check box on the right. */
function SwitchButton({
    id,
    label,
    checked,
    onChange,
}: {
    readonly id?: string;
    readonly label: string;
    readonly checked: boolean;
    readonly onChange: (value: boolean) => void;
}) {
    return (
        <button
            {...(id === undefined ? {} : { id })}
            type='button'
            role='switch'
            aria-checked={checked}
            aria-label={label}
            onClick={() => onChange(!checked)}
            className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border transition-colors',
                checked
                    ? 'border-light-primary bg-light-primary text-light-on-primary dark:border-dark-primary dark:bg-dark-primary dark:text-dark-on-primary'
                    : 'border-light-outline bg-light-surface text-transparent dark:border-dark-outline dark:bg-dark-surface'
            )}
        >
            <Check className='size-4' aria-hidden />
        </button>
    );
}

export function ToggleSetting({
    fieldKey,
    label,
    help,
    checked,
    onChange,
}: {
    readonly fieldKey: string;
    readonly label: string;
    readonly help?: string | undefined;
    readonly checked: boolean;
    readonly onChange: (value: boolean) => void;
}) {
    const id = fieldElementId(fieldKey);

    return (
        <div
            id={id}
            className='flex items-center justify-between gap-sm rounded-sm border border-light-outline bg-light-surface px-sm py-xs dark:border-dark-outline dark:bg-dark-surface'
        >
            <div className='flex min-w-0 flex-col'>
                <label
                    htmlFor={`${id}-control`}
                    className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'
                >
                    {label}
                </label>
                {help !== undefined && (
                    <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {help}
                    </span>
                )}
            </div>
            <SwitchButton id={`${id}-control`} label={label} checked={checked} onChange={onChange} />
        </div>
    );
}

export function SelectSetting({
    fieldKey,
    label,
    help,
    value,
    options,
    onChange,
}: {
    readonly fieldKey: string;
    readonly label: string;
    readonly help?: string | undefined;
    readonly value: string;
    readonly options: readonly { readonly value: string; readonly label: string }[];
    readonly onChange: (value: string) => void;
}) {
    return (
        <FieldWrap fieldKey={fieldKey} label={label} help={help}>
            <div className='relative'>
                <select
                    id={`${fieldElementId(fieldKey)}-control`}
                    className={cn(INPUT, 'appearance-none pr-8')}
                    value={value}
                    onChange={(event) => onChange(event.currentTarget.value)}
                >
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
                <ChevronDown
                    className='pointer-events-none absolute top-1/2 right-sm size-4 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    aria-hidden
                />
            </div>
        </FieldWrap>
    );
}

export function Segmented<T extends string>({
    fieldKey,
    label,
    value,
    options,
    onChange,
    className,
}: {
    readonly fieldKey?: string;
    readonly label: string;
    readonly value: T;
    readonly options: readonly { readonly value: T; readonly label: string; readonly icon?: ReactNode }[];
    readonly onChange: (value: T) => void;
    readonly className?: string;
}) {
    return (
        <div
            {...(fieldKey === undefined ? {} : { id: fieldElementId(fieldKey) })}
            role='tablist'
            aria-label={label}
            className={cn(
                'grid auto-cols-fr grid-flow-col gap-0 rounded-sm border border-light-outline bg-light-surface p-xs dark:border-dark-outline dark:bg-dark-surface',
                className
            )}
        >
            {options.map((option) => {
                const active = option.value === value;

                return (
                    <button
                        key={option.value}
                        type='button'
                        role='tab'
                        aria-selected={active}
                        onClick={() => onChange(option.value)}
                        className={cx(
                            'inline-flex h-8 items-center justify-center gap-xs rounded-sm px-sm font-label text-label-sm transition-colors',
                            active
                                ? 'bg-light-surface-container-high text-light-on-surface dark:bg-dark-surface-container-high dark:text-dark-on-surface'
                                : 'text-light-on-surface-variant hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                        )}
                    >
                        {option.icon}
                        <span className='truncate'>{option.label}</span>
                    </button>
                );
            })}
        </div>
    );
}

/** A colour row: swatch (native colour picker) + editable hex value. */
export function ColorSetting({
    fieldKey,
    label,
    help,
    value,
    onChange,
}: {
    readonly fieldKey: string;
    readonly label: string;
    readonly help?: string | undefined;
    readonly value: string;
    readonly onChange: (value: string) => void;
}) {
    return (
        <FieldWrap fieldKey={fieldKey} label={label} help={help}>
            <div className='flex items-center gap-sm'>
                <input
                    type='color'
                    aria-label={`${label} colour picker`}
                    value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000'}
                    onChange={(event) => onChange(event.currentTarget.value)}
                    className='h-8 w-9 shrink-0 cursor-pointer rounded-sm border border-light-outline bg-transparent p-0 dark:border-dark-outline'
                />
                <input
                    id={`${fieldElementId(fieldKey)}-control`}
                    type='text'
                    aria-label={label}
                    className={cn(INPUT, 'font-mono text-mono-sm')}
                    value={value}
                    maxLength={32}
                    onChange={(event) => onChange(event.currentTarget.value)}
                />
            </div>
        </FieldWrap>
    );
}

export function SliderSetting({
    fieldKey,
    label,
    value,
    min,
    max,
    step = 1,
    unit = '',
    onChange,
}: {
    readonly fieldKey: string;
    readonly label: string;
    readonly value: number;
    readonly min: number;
    readonly max: number;
    readonly step?: number;
    readonly unit?: string;
    readonly onChange: (value: number) => void;
}) {
    const id = fieldElementId(fieldKey);

    return (
        <div id={id} className='flex flex-col gap-xs'>
            <div className='flex items-center justify-between gap-sm'>
                <label
                    htmlFor={`${id}-control`}
                    className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'
                >
                    {label}
                </label>
                <span className='font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface'>
                    {value}
                    {unit}
                </span>
            </div>
            <input
                id={`${id}-control`}
                type='range'
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(event) => onChange(Number(event.currentTarget.value))}
                className='h-1.5 w-full cursor-pointer appearance-none rounded-full bg-light-surface-container-high accent-light-primary dark:bg-dark-surface-container-high dark:accent-dark-primary'
            />
        </div>
    );
}

/** A small text link-style button used inside cards (Add, Create, ...). */
export function CardAction({
    children,
    onClick,
    icon,
    tone = 'primary',
}: {
    readonly children: ReactNode;
    readonly onClick: () => void;
    readonly icon?: ReactNode;
    readonly tone?: 'primary' | 'neutral';
}) {
    return (
        <button
            type='button'
            onClick={onClick}
            className={cx(
                'inline-flex h-7 shrink-0 items-center gap-xs rounded-sm border px-sm font-label text-label-sm transition-colors',
                tone === 'primary'
                    ? 'border-light-primary/40 bg-light-primary/10 text-light-primary hover:bg-light-primary/20 dark:border-dark-primary/40 dark:bg-dark-primary/10 dark:text-dark-primary-text'
                    : 'border-light-outline bg-light-surface text-light-on-surface-variant hover:text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
            )}
        >
            {icon}
            {children}
        </button>
    );
}

/**
 * What a panel shows instead of its list when the request failed: the message and a way to ask
 * again. Panels that load their own content (egg images, sign-in gallery) share it.
 */
export function PanelError({
    title,
    message,
    onRetry,
    retrying = false,
}: {
    readonly title: string;
    readonly message: string;
    readonly onRetry: () => void;
    readonly retrying?: boolean;
}) {
    return (
        <div
            role='alert'
            className='flex flex-col gap-sm rounded-sm border border-light-error/40 bg-light-error/10 p-md dark:border-dark-error/40 dark:bg-dark-error/10'
        >
            <div className='flex items-center gap-sm'>
                <CircleAlert className='size-4 shrink-0 text-light-error dark:text-dark-error' aria-hidden />
                <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                    {title}
                </span>
            </div>
            <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {message}
            </p>
            <button
                type='button'
                onClick={onRetry}
                disabled={retrying}
                className='inline-flex h-8 items-center justify-center gap-xs self-start rounded-sm border border-light-outline bg-light-surface px-sm font-label text-label-sm text-light-on-surface transition-colors hover:border-light-primary disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-primary'
            >
                {retrying ? (
                    <LoaderCircle className='size-4 animate-spin' aria-hidden />
                ) : (
                    <RotateCcw className='size-3.5' aria-hidden />
                )}
                Try again
            </button>
        </div>
    );
}

/** The dashed "nothing here yet" box of a panel, with the icon of what is missing. */
export function PanelEmpty({
    icon: Glyph,
    title,
    description,
}: {
    readonly icon: ComponentType<{ readonly className?: string; readonly 'aria-hidden'?: boolean }>;
    readonly title: string;
    readonly description: string;
}) {
    return (
        <div className='flex flex-col items-center justify-center gap-sm rounded-sm border border-dashed border-light-outline bg-light-surface p-lg text-center dark:border-dark-outline dark:bg-dark-surface'>
            <span className='flex size-10 items-center justify-center rounded-sm bg-light-surface-container-high text-light-primary dark:bg-dark-surface-container-high dark:text-dark-primary'>
                <Glyph className='size-5' aria-hidden />
            </span>
            <p className='font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>{title}</p>
            <p className='max-w-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {description}
            </p>
        </div>
    );
}

export interface ReorderEntry {
    readonly id: string;
    readonly label: string;
    /** Short status text on the right (Stitch: "Active", "Optional", "#1"). */
    readonly trailing?: string;
    readonly trailingClass?: string;
    /** Whether the entry is on; the list draws a switch when it is given. */
    readonly checked?: boolean;
}

/**
 * The Stitch drag-to-reorder list: a grab handle, the label, an optional status and up/down
 * buttons for keyboard users. Native HTML5 drag and drop reorders the array; `onChange` receives
 * the new id order.
 */
export function ReorderList({
    ariaLabel,
    entries,
    onToggle,
    onChange,
}: {
    readonly ariaLabel: string;
    readonly entries: readonly ReorderEntry[];
    readonly onToggle?: (id: string, checked: boolean) => void;
    readonly onChange: (ids: string[]) => void;
}) {
    const [dragId, setDragId] = useState<string | null>(null);
    const [overId, setOverId] = useState<string | null>(null);

    const move = (index: number, delta: number): void => {
        const target = index + delta;
        if (target < 0 || target >= entries.length) return;
        const ids = entries.map((entry) => entry.id);
        const moved = ids.splice(index, 1)[0];
        if (moved === undefined) return;
        ids.splice(target, 0, moved);
        onChange(ids);
    };

    return (
        <ul aria-label={ariaLabel} className='flex flex-col gap-xs'>
            {entries.map((entry, index) => (
                <li
                    key={entry.id}
                    draggable
                    onDragStart={(event) => {
                        setDragId(entry.id);
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', entry.id);
                    }}
                    onDragEnd={() => {
                        setDragId(null);
                        setOverId(null);
                    }}
                    onDragOver={(event) => {
                        event.preventDefault();
                        if (dragId !== null && dragId !== entry.id) setOverId(entry.id);
                    }}
                    onDrop={(event) => {
                        event.preventDefault();
                        if (dragId === null || dragId === entry.id) {
                            setDragId(null);
                            setOverId(null);
                            return;
                        }
                        const from = entries.findIndex((candidate) => candidate.id === dragId);
                        const ids = entries.map((candidate) => candidate.id);
                        const moved = ids.splice(from, 1)[0];
                        if (moved === undefined) return;
                        ids.splice(index, 0, moved);
                        onChange(ids);
                        setDragId(null);
                        setOverId(null);
                    }}
                    className={cn(
                        'flex cursor-grab items-center justify-between gap-sm rounded-sm border bg-light-surface px-sm py-xs transition-colors active:cursor-grabbing dark:bg-dark-surface',
                        dragId === entry.id
                            ? 'opacity-60'
                            : overId === entry.id
                              ? 'border-light-primary dark:border-dark-primary'
                              : 'border-light-outline dark:border-dark-outline'
                    )}
                >
                    <span className='flex min-w-0 items-center gap-xs font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                        <GripVertical
                            className='size-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            aria-hidden
                        />
                        <span className='truncate'>{entry.label}</span>
                    </span>
                    <span className='flex shrink-0 items-center gap-xs'>
                        {entry.trailing !== undefined && (
                            <span
                                className={cn(
                                    'font-mono text-mono-sm',
                                    entry.trailingClass ??
                                        'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                )}
                            >
                                {entry.trailing}
                            </span>
                        )}
                        {entry.checked !== undefined && (
                            <SwitchButton
                                label={`Show ${entry.label}`}
                                checked={entry.checked}
                                onChange={(checked) => onToggle?.(entry.id, checked)}
                            />
                        )}
                        <button
                            type='button'
                            aria-label={`Move ${entry.label} up`}
                            disabled={index === 0}
                            onClick={() => move(index, -1)}
                            className='flex size-6 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface disabled:opacity-30 dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface'
                        >
                            <ChevronUp className='size-3.5' aria-hidden />
                        </button>
                        <button
                            type='button'
                            aria-label={`Move ${entry.label} down`}
                            disabled={index === entries.length - 1}
                            onClick={() => move(index, 1)}
                            className='flex size-6 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface disabled:opacity-30 dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface'
                        >
                            <ChevronDown className='size-3.5' aria-hidden />
                        </button>
                    </span>
                </li>
            ))}
        </ul>
    );
}
