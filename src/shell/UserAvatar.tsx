import { cn } from '../ui/cn';

/** Up to two initials from the username: "alex" -> "A", "Alex Kowalski" -> "AK", "neo_1775" -> "N1". */
export function initialsOf(username: string): string {
    const parts = username
        .trim()
        .split(/[\s._-]+/)
        .filter((part) => part !== '');
    const initials = parts
        .slice(0, 2)
        .map((part) => Array.from(part)[0] ?? '')
        .join('')
        .toUpperCase();

    return initials === '' ? '?' : initials;
}

export interface UserAvatarProps {
    readonly username: string;
    /** The user's uploaded picture; the initials stand in when it is null. */
    readonly image: string | null;
    readonly className?: string;
}

/** The Stitch initials circle of the sidebar footer (32px), or the uploaded picture inside it. */
export function UserAvatar({ username, image, className }: UserAvatarProps) {
    return (
        <span
            aria-hidden='true'
            className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full',
                'border border-light-primary/35 bg-light-primary/20 font-label text-label-md text-light-primary',
                'dark:border-dark-primary/40 dark:bg-dark-primary/20 dark:text-dark-primary-text',
                className
            )}
            data-plasma-avatar=''
        >
            {image !== null && image !== '' ? (
                <img src={image} alt='' className='h-full w-full object-cover' />
            ) : (
                initialsOf(username)
            )}
        </span>
    );
}
