import { useState, type ReactNode } from 'react';
import { toast } from '@pterodactyl/sdk';
import { useT } from '../i18n';
import { Icon, type SymbolName } from '../icons';
import { copyText } from '../ui/clipboard';
import { Skeleton } from '../ui/Skeleton';
import {
    cardClass,
    emptyBoxClass,
    emptyBoxIconClass,
    emptyBoxTextClass,
    iconTileButtonClass,
    smallQuietButtonClass,
} from './styles';
import { cn } from '../ui/cn';

/** Inline busy indicator for buttons and panels; assistive tech gets `aria-busy` instead. */
export function AccountSpinner({ className }: { readonly className?: string | undefined }) {
    return <span aria-hidden='true' className={cn('plasma-account-spinner', className)} />;
}

export interface CopyTextButtonProps {
    /** The text placed on the clipboard. */
    readonly text: string;
    /** Names what is copied for assistive tech and the toast: "secret key", "recovery codes". */
    readonly label: string;
    readonly className?: string | undefined;
}

/** Copies a secret or fingerprint, confirms with a check mark and a localized toast, reports failure. */
export function CopyTextButton({ text, label, className }: CopyTextButtonProps) {
    const { t } = useT('account');
    const [copied, setCopied] = useState(false);
    const ariaLabel = t('copy_aria', { label });

    const copy = async () => {
        if (await copyText(text)) {
            setCopied(true);
            toast.success(t('copy_done'));
            window.setTimeout(() => setCopied(false), 1500);
        } else {
            toast.error(t('copy_failed'));
        }
    };

    return (
        <button
            type='button'
            onClick={() => void copy()}
            aria-label={ariaLabel}
            title={ariaLabel}
            className={cn(iconTileButtonClass, 'h-8 w-8', className)}
        >
            <Icon name={copied ? 'check_circle' : 'content_copy'} className='text-title-md' />
        </button>
    );
}

export interface RetryButtonProps {
    readonly onRetry: () => void;
    readonly className?: string | undefined;
}

export function RetryButton({ onRetry, className }: RetryButtonProps) {
    const { t } = useT('account');

    return (
        <button type='button' onClick={onRetry} className={cn(smallQuietButtonClass, className)}>
            <Icon name='refresh' className='text-title-md' />
            <span>{t('try_again')}</span>
        </button>
    );
}

export interface EmptyBoxProps {
    readonly icon: SymbolName;
    readonly children: ReactNode;
}

/** The Stitch dashed empty box inside a list card. */
export function EmptyBox({ icon, children }: EmptyBoxProps) {
    return (
        <div className={emptyBoxClass} data-plasma-empty-box=''>
            <div className={emptyBoxIconClass} aria-hidden='true'>
                <Icon name={icon} className='text-headline-md' />
            </div>
            <p className={emptyBoxTextClass}>{children}</p>
        </div>
    );
}

/** A card-shaped placeholder for a page whose data (and therefore its two cards) is still loading. */
export function CardSkeleton({ className }: { readonly className?: string | undefined }) {
    return (
        <div className={cn(cardClass, className)} aria-hidden='true' data-plasma-skeleton-card=''>
            <div className='flex items-center gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
                <Skeleton className='h-9 w-9 rounded' />
                <Skeleton className='h-5 w-40' />
            </div>
            <Skeleton className='h-10 w-full' />
            <Skeleton className='h-24 w-full' />
            <Skeleton className='h-10 w-32 self-end' />
        </div>
    );
}
