import type { ReactNode } from 'react';
import { cn } from './cn';

export interface SkeletonProps {
    /** Size and shape with utilities, matching the content it stands in for: `h-4 w-32 rounded-sm`. */
    readonly className?: string;
}

/** A placeholder block in the shape of the content still loading; decorative, so hidden from assistive tech. */
export function Skeleton({ className }: SkeletonProps) {
    return <span aria-hidden className={cn('plasma-skeleton block rounded-md', className)} />;
}

export interface SkeletonGroupProps {
    /** What is loading, announced once for the whole group. */
    readonly label: string;
    readonly className?: string;
    readonly children: ReactNode;
}

/** Groups skeletons into one busy region, so a screen reader hears "Loading servers" instead of silence. */
export function SkeletonGroup({ label, className, children }: SkeletonGroupProps) {
    return (
        <div role='status' aria-busy='true' aria-label={label} className={className}>
            {children}
        </div>
    );
}
