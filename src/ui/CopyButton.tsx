import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from '@pterodactyl/sdk';
import { copyText } from './clipboard';
import { cn } from './cn';

export interface CopyButtonProps {
    readonly text: string;
    /** Names what is copied for assistive tech and the notice: "server address". */
    readonly label: string;
    readonly className?: string;
    /** Localized strings (i18n): when omitted the English defaults below are used. */
    readonly ariaLabel?: string;
    readonly copiedMessage?: string;
    readonly failedMessage?: string;
}

/** An icon button that copies `text`, confirms with a check mark and a toast, and reports a failure. */
export function CopyButton({ text, label, className, ariaLabel, copiedMessage, failedMessage }: CopyButtonProps) {
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        if (await copyText(text)) {
            setCopied(true);
            toast.success(copiedMessage ?? `Copied ${label}.`);
            window.setTimeout(() => setCopied(false), 1500);
        } else {
            toast.error(failedMessage ?? `Could not copy the ${label}. Select it and copy it by hand.`);
        }
    };

    const Glyph = copied ? Check : Copy;

    return (
        <button
            type='button'
            aria-label={ariaLabel ?? `Copy ${label}`}
            onClick={() => void copy()}
            className={cn('plasma-icon-button', className)}
        >
            <Glyph className='size-4' aria-hidden />
        </button>
    );
}
