import { useEffect, useRef } from 'react';
import { CHECKBOX } from './filesStyles';
import { cn } from '../ui/cn';

export interface SelectionCheckboxProps {
    readonly checked: boolean;
    /** Some, not all: the native indeterminate state of the select-all box. */
    readonly indeterminate?: boolean;
    readonly label: string;
    readonly disabled?: boolean;
    readonly onChange: (checked: boolean) => void;
    readonly className?: string;
}

/** A native checkbox: keyboard, form and screen-reader behaviour come from the platform. */
export function SelectionCheckbox({
    checked,
    indeterminate = false,
    label,
    disabled = false,
    onChange,
    className,
}: SelectionCheckboxProps) {
    const ref = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (ref.current !== null) ref.current.indeterminate = indeterminate;
    }, [indeterminate]);

    return (
        <input
            ref={ref}
            type='checkbox'
            checked={checked}
            disabled={disabled}
            aria-label={label}
            onChange={(event) => onChange(event.currentTarget.checked)}
            className={cn(CHECKBOX, className)}
        />
    );
}
