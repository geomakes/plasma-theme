import { useCopyrightText } from '../core/configStore';
import { cn } from '../ui/cn';

/**
 * The account screens' footer: the administrator's copyright text (from the provider config)
 * centred at the bottom of the page, or nothing when it is not configured. The activity page
 * places its own footer row next to the log's result count, so it can hide this one.
 */
export function AccountFooter({ className }: { readonly className?: string | undefined }) {
    const copyright = useCopyrightText();

    if (copyright === null) return null;

    return (
        <footer
            className={cn(
                'mt-auto pt-md text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant',
                className
            )}
            data-plasma-account-footer=''
        >
            {copyright}
        </footer>
    );
}
