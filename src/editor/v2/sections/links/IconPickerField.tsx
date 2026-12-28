import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useAutoFocus } from '../../../../ui/focus';
import { fieldElementId } from '../../../editorModel';
import type { IconChoice } from './linkModel';
import { cn } from '../../../../ui/cn';

/*
 * The Stitch-styled icon chooser for link dialogs: a trigger that opens an inline panel with
 * search, the curated lucide grid, an optional "No icon" choice and an optional custom icon name.
 */

const CUSTOM_NAME = /^[a-z0-9-]+$/;

const INPUT =
    'h-8 w-full rounded-sm border border-light-outline bg-light-surface px-sm font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:border-dark-primary dark:focus:ring-dark-primary';

function choiceClass(selected: boolean): string {
    return cn(
        'flex h-8 min-w-0 items-center gap-xs rounded-sm border px-sm text-left font-label text-label-sm transition-colors',
        selected
            ? 'border-light-primary bg-light-primary/10 text-light-primary dark:border-dark-primary dark:bg-dark-primary/10 dark:text-dark-primary-text'
            : 'border-light-outline bg-light-surface text-light-on-surface hover:border-light-primary/50 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-primary/50'
    );
}

export interface IconPickerFieldProps {
    readonly fieldKey: string;
    readonly label: string;
    readonly help?: string;
    readonly value: string;
    readonly onChange: (name: string) => void;
    readonly choices: readonly IconChoice[];
    /** Glyph shown when the value is blank or not one of `choices`. */
    readonly fallbackIcon: LucideIcon;
    readonly allowCustom?: boolean;
    /** Offer a "No icon" choice (a link may have no icon). */
    readonly allowClear?: boolean;
}

export function IconPickerField({
    fieldKey,
    label,
    help,
    value,
    onChange,
    choices,
    fallbackIcon: Fallback,
    allowCustom = false,
    allowClear = false,
}: IconPickerFieldProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const helpId = useId();
    const panelId = useId();
    const searchId = useId();
    useAutoFocus(searchId, open);
    const term = query.trim().toLowerCase();
    const matches = choices.filter((choice) => term === '' || choice.name.includes(term));
    const current = choices.find((choice) => choice.name === value);
    const Current = current?.icon ?? Fallback;
    const customName = query.trim().toLowerCase();
    const canUseCustom =
        allowCustom && CUSTOM_NAME.test(customName) && !choices.some((choice) => choice.name === customName);

    const choose = (name: string) => {
        onChange(name);
        setOpen(false);
        setQuery('');
    };

    return (
        <div id={fieldElementId(fieldKey)} className='flex flex-col gap-xs'>
            <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>{label}</span>
            <div className='flex flex-col gap-xs'>
                <button
                    type='button'
                    aria-expanded={open}
                    aria-controls={panelId}
                    aria-describedby={help === undefined ? undefined : helpId}
                    onClick={() => setOpen((isOpen) => !isOpen)}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape' && open) {
                            event.stopPropagation();
                            setOpen(false);
                        }
                    }}
                    className={cn(
                        'flex h-9 w-full items-center gap-sm rounded-sm border bg-light-surface px-sm text-left font-body text-body-sm transition-colors focus:outline-none focus:ring-1 focus:ring-light-primary dark:bg-dark-surface dark:focus:ring-dark-primary',
                        open
                            ? 'border-light-primary dark:border-dark-primary'
                            : 'border-light-outline hover:border-light-on-surface-variant/50 dark:border-dark-outline dark:hover:border-dark-on-surface-variant/50'
                    )}
                >
                    <Current className='size-4 shrink-0 text-light-primary dark:text-dark-primary-text' aria-hidden />
                    <span
                        className={cn(
                            'min-w-0 flex-1 truncate',
                            value === ''
                                ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                : 'text-light-on-surface dark:text-dark-on-surface'
                        )}
                    >
                        {value === '' ? (allowClear ? 'No icon' : 'Choose an icon') : value}
                    </span>
                    <ChevronDown
                        className={cn(
                            'size-4 shrink-0 text-light-on-surface-variant transition-transform dark:text-dark-on-surface-variant',
                            open && 'rotate-180'
                        )}
                        aria-hidden
                    />
                </button>

                {open && (
                    <div
                        id={panelId}
                        className='flex flex-col gap-xs rounded-sm border border-light-outline bg-light-surface-container p-sm dark:border-dark-outline dark:bg-dark-surface-container'
                    >
                        <input
                            id={searchId}
                            type='search'
                            aria-label='Search icons'
                            placeholder='Search icons'
                            value={query}
                            onChange={(event) => setQuery(event.currentTarget.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Escape') {
                                    event.stopPropagation();
                                    setOpen(false);
                                }
                            }}
                            className={INPUT}
                        />
                        <div
                            role='group'
                            aria-label={`${label} choices`}
                            className='grid max-h-56 grid-cols-2 gap-xs overflow-y-auto'
                        >
                            {allowClear && term === '' && (
                                <button
                                    type='button'
                                    aria-pressed={value === ''}
                                    onClick={() => choose('')}
                                    className={choiceClass(value === '')}
                                >
                                    <span className='truncate'>No icon</span>
                                </button>
                            )}
                            {matches.map((choice) => {
                                const Glyph = choice.icon;
                                const selected = choice.name === value;

                                return (
                                    <button
                                        key={choice.name}
                                        type='button'
                                        aria-pressed={selected}
                                        onClick={() => choose(choice.name)}
                                        className={choiceClass(selected)}
                                    >
                                        <Glyph className='size-3.5 shrink-0' aria-hidden />
                                        <span className='truncate'>{choice.name}</span>
                                    </button>
                                );
                            })}
                            {canUseCustom && (
                                <button
                                    type='button'
                                    onClick={() => choose(customName)}
                                    className={cn(choiceClass(false), 'col-span-2 justify-center')}
                                >
                                    Use “{customName}”
                                </button>
                            )}
                        </div>
                        {matches.length === 0 && !canUseCustom && (
                            <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                No icons match “{query.trim()}”.
                            </p>
                        )}
                    </div>
                )}
            </div>
            {help !== undefined && (
                <p
                    id={helpId}
                    className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                >
                    {help}
                </p>
            )}
        </div>
    );
}
