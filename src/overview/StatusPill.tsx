import type { StatusTone } from './serverState';
import { cn } from '../ui/cn';

export interface TonePillProps {
    readonly label: string;
    readonly tone: StatusTone;
    readonly className?: string | undefined;
}

const TONE_CLASS: Record<StatusTone, string> = {
    success:
        'border-light-success/30 bg-light-success/15 text-light-success dark:border-dark-success/30 dark:bg-dark-success/15 dark:text-dark-success',
    warning:
        'border-light-warning/30 bg-light-warning/15 text-light-warning dark:border-dark-warning/30 dark:bg-dark-warning/15 dark:text-dark-warning',
    danger: 'border-light-error/30 bg-light-error/15 text-light-error dark:border-dark-error/30 dark:bg-dark-error/15 dark:text-dark-error',
    neutral:
        'border-light-outline bg-light-surface-container-high text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant',
};

/** A status word with its dot and a tinted Stitch pill: state is never carried by colour alone. */
export function TonePill({ label, tone, className }: TonePillProps) {
    return (
        <span
            role='status'
            data-plasma-tone={tone}
            className={cn(
                'inline-flex max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-sm py-0.5 font-label text-label-sm',
                TONE_CLASS[tone],
                className
            )}
        >
            <span className='h-1.5 w-1.5 shrink-0 rounded-full bg-current' aria-hidden='true' />
            {label}
        </span>
    );
}
