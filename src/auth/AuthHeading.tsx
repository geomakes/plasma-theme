import { cn } from '../ui/cn';

export interface AuthHeadingProps {
    readonly title: string;
    readonly description?: string;
    readonly className?: string;
}

/** The single heading of an auth page: the Stitch headline-lg and a body-md sentence of context. */
export function AuthHeading({ title, description, className }: AuthHeadingProps) {
    return (
        <header className={cn('flex flex-col gap-xs', className)}>
            <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>{title}</h1>
            {description !== undefined && (
                <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {description}
                </p>
            )}
        </header>
    );
}
