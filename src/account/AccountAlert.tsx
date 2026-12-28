import type { ReactNode } from 'react';
import { Icon, type SymbolName } from '../icons';
import { cn } from '../ui/cn';

export type AccountAlertTone = 'success' | 'danger' | 'info';

const TONE: Record<AccountAlertTone, string> = {
    success:
        'border-light-success/30 bg-light-success/15 text-light-success dark:border-dark-success/30 dark:bg-dark-success/15 dark:text-dark-success',
    danger: 'border-light-error/30 bg-light-error/10 text-light-error dark:border-dark-error/40 dark:bg-dark-error/15 dark:text-dark-primary-text',
    info: 'border-light-primary/30 bg-light-primary/10 text-light-on-surface dark:border-dark-primary/40 dark:bg-dark-primary/15 dark:text-dark-on-surface',
};

const DEFAULT_ICON: Record<AccountAlertTone, SymbolName> = {
    success: 'check_circle',
    danger: 'warning',
    info: 'info',
};

export interface AccountAlertProps {
    readonly tone?: AccountAlertTone | undefined;
    readonly title?: string | undefined;
    readonly icon?: SymbolName | undefined;
    readonly children?: ReactNode;
    /** A retry or follow-up control inside the notice. */
    readonly action?: ReactNode;
    readonly onDismiss?: (() => void) | undefined;
    /** Accessible name of the close button, such as "Dismiss". */
    readonly dismissLabel?: string | undefined;
    readonly role?: 'alert' | 'status' | undefined;
    readonly className?: string | undefined;
}

/** A message strip in the Stitch tones (success, danger, informational), used for notices and failures. */
export function AccountAlert({
    tone = 'info',
    title,
    icon,
    children,
    action,
    onDismiss,
    dismissLabel,
    role,
    className,
}: AccountAlertProps) {
    return (
        <div
            role={role}
            className={cn(
                'flex flex-wrap items-start justify-between gap-md rounded-lg border px-lg py-md font-body text-body-sm',
                TONE[tone],
                className
            )}
            data-plasma-alert={tone}
        >
            <div className='flex min-w-0 items-start gap-md'>
                <Icon name={icon ?? DEFAULT_ICON[tone]} className='mt-0.5 shrink-0 text-title-md' />
                <div className='flex min-w-0 flex-col gap-xs'>
                    {title !== undefined && <p className='font-label text-label-md'>{title}</p>}
                    {children !== undefined && <div className='min-w-0'>{children}</div>}
                    {action !== undefined && <div className='mt-xs flex flex-wrap items-center gap-sm'>{action}</div>}
                </div>
            </div>
            {onDismiss !== undefined && (
                <button
                    type='button'
                    onClick={onDismiss}
                    aria-label={dismissLabel}
                    className='inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current'
                >
                    <Icon name='close' className='text-title-md' />
                </button>
            )}
        </div>
    );
}
