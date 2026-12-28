import { useDocumentTitle } from '../overview/useDocumentTitle';
import { useCopyrightText } from '../core/configStore';
import { Icon } from '../icons';
import { cn } from '../ui/cn';
import { useCurrentServer } from '../core/panelHost';

/*
 * Page chrome shared by the server areas: the copyright line under every server page and the
 * full-width failure block. The heading, sections and dialogs stay with their area; only the frame
 * that would otherwise be copied several times lives here.
 */

/** The copyright footer of a Stitch server page; reads the administrator's `copyright_text`. */
export function ServerPageFooter({ className }: { readonly className?: string }) {
    const copyright = useCopyrightText();

    if (copyright === null) return null;

    return (
        <footer
            className={cn(
                'mt-auto flex items-center justify-center border-t border-light-outline/60 pt-md dark:border-dark-outline/60',
                className
            )}
        >
            <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {copyright}
            </span>
        </footer>
    );
}

export interface ServerPageErrorProps {
    readonly title: string;
    /** The engine's error message; already reported for people by the page model. */
    readonly message: string;
    readonly retryLabel: string;
    readonly onRetry: () => void;
    readonly className?: string;
}

/** A full-width page failure: what failed, the engine's message and a retry button. */
export function ServerPageError({ title, message, retryLabel, onRetry, className }: ServerPageErrorProps) {
    return (
        <section
            role='alert'
            className={cn(
                'flex flex-col items-center justify-center gap-sm rounded-lg border border-light-outline bg-light-surface-container px-xl py-2xl text-center dark:border-dark-outline dark:bg-dark-surface-container',
                className
            )}
        >
            <span
                className='flex h-11 w-11 items-center justify-center rounded border border-light-error/30 bg-light-error/15 text-light-error dark:border-dark-error/30 dark:bg-dark-error/15 dark:text-dark-error'
                aria-hidden='true'
            >
                <Icon name='warning' className='text-headline-md' />
            </span>
            <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>{title}</h2>
            {message !== '' && (
                <p className='max-w-xl break-words font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {message}
                </p>
            )}
            <button
                type='button'
                onClick={onRetry}
                className='mt-sm inline-flex h-9 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container-high px-md font-label text-label-md text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-primary/50 dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface dark:hover:border-dark-primary/50'
            >
                <Icon name='refresh' className='text-title-md' />
                {retryLabel}
            </button>
        </section>
    );
}

/**
 * Titles the document with the current server's name and the page title. Falls back to the page
 * title alone when no server context is mounted (tests render page views without the Panel host).
 */
export function useServerPageTitle(pageTitle: string): void {
    const server = useCurrentServer();
    useDocumentTitle(server === undefined ? pageTitle : `${server.attributes.name} | ${pageTitle}`);
}
