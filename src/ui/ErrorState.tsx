import { CircleAlert, RotateCcw } from 'lucide-react';
import { Alert, Button } from '@pterodactyl/sdk';
import { EmptyState } from './EmptyState';

export interface ErrorStateProps {
    /** What failed, in words for a person (never a raw provider or stack message). */
    readonly message: string;
    readonly onRetry?: () => void;
    readonly retrying?: boolean;
    /** `inline` sits at the top of the affected card; `page` replaces a whole view. */
    readonly layout?: 'inline' | 'page';
    readonly title?: string;
    readonly className?: string;
}

function RetryButton({ onRetry, retrying }: { readonly onRetry: () => void; readonly retrying: boolean }) {
    return (
        <Button size='small' isSecondary onClick={onRetry} isLoading={retrying}>
            <RotateCcw className='size-4' aria-hidden />
            Try again
        </Button>
    );
}

/** A failure with a way out: an inline danger alert, or the empty layout with a destructive icon. */
export function ErrorState({
    message,
    onRetry,
    retrying = false,
    layout = 'inline',
    title = 'Something went wrong',
    className,
}: ErrorStateProps) {
    const retry = onRetry === undefined ? undefined : <RetryButton onRetry={onRetry} retrying={retrying} />;

    if (layout === 'page') {
        return (
            <EmptyState
                icon={CircleAlert}
                tone='danger'
                title={title}
                description={message}
                action={retry}
                {...(className === undefined ? {} : { className })}
            />
        );
    }

    return (
        <Alert type='danger' title={title} {...(className === undefined ? {} : { className })}>
            <div className='flex flex-wrap items-center justify-between gap-3'>
                <span>{message}</span>
                {retry}
            </div>
        </Alert>
    );
}
