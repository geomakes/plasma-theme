import { useEffect, useRef, useState } from 'react';
import { toast } from '@pterodactyl/sdk';
import { Icon } from '../icons';
import { copyText } from '../ui/clipboard';
import { cn } from '../ui/cn';

export interface CopyValueButtonProps {
    /** The real value put on the clipboard. */
    readonly value: string;
    /** The accessible name and tooltip: "Copy server address". */
    readonly label: string;
    /** Toast shown after a successful copy. */
    readonly copiedMessage: string;
    /** Toast shown when neither clipboard path worked. */
    readonly failedMessage: string;
    readonly className?: string;
}

/**
 * The Stitch icon-only copy action. It copies `value` (never a label or a shortened display),
 * confirms with a check icon and a toast, and reports failure instead of claiming success.
 */
export function CopyValueButton({ value, label, copiedMessage, failedMessage, className }: CopyValueButtonProps) {
    const [copied, setCopied] = useState(false);
    const resetTimer = useRef<number | null>(null);

    useEffect(
        () => () => {
            if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
        },
        []
    );

    const copy = async () => {
        if (!(await copyText(value))) {
            toast.error(failedMessage);

            return;
        }
        setCopied(true);
        toast.success(copiedMessage);
        if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
        resetTimer.current = window.setTimeout(() => setCopied(false), 1500);
    };

    return (
        <button
            type='button'
            aria-label={label}
            title={label}
            onClick={() => void copy()}
            className={cn(
                'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface dark:focus-visible:ring-dark-primary',
                className
            )}
        >
            <Icon name={copied ? 'check_circle' : 'content_copy'} className='text-body-md' />
        </button>
    );
}
