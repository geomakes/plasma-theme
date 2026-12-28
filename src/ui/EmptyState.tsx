import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@pterodactyl/sdk';
import { cn } from './cn';

export interface EmptyStateProps {
    readonly icon: LucideIcon;
    readonly title: string;
    /** One sentence on what would appear here and how to get it. */
    readonly description?: ReactNode;
    /** The one action that populates the view, such as a "Create database" button. */
    readonly action?: ReactNode;
    /** `compact` inside a card, table or dialog. */
    readonly size?: 'default' | 'compact';
    /** `danger` tints the icon for a page-level failure (see ErrorState). */
    readonly tone?: 'neutral' | 'danger';
    readonly className?: string;
}

/** The SDK `Empty` composed the Plasma way: tonal icon circle, title, one sentence, one action. */
export function EmptyState({
    icon: Glyph,
    title,
    description,
    action,
    size = 'default',
    tone = 'neutral',
    className,
}: EmptyStateProps) {
    return (
        <Empty size={size} className={cn('plasma-empty', className)} data-plasma-tone={tone}>
            <EmptyHeader>
                <EmptyMedia variant='icon' className='plasma-empty-icon'>
                    <Glyph aria-hidden />
                </EmptyMedia>
                <EmptyTitle>{title}</EmptyTitle>
                {description !== undefined && <EmptyDescription>{description}</EmptyDescription>}
            </EmptyHeader>
            {action !== undefined && <EmptyContent>{action}</EmptyContent>}
        </Empty>
    );
}
