import { useId, type ReactNode } from 'react';
import { Icon, type SymbolName } from '../icons';
import {
    cardClass,
    cardDescriptionClass,
    cardHeaderClass,
    cardHeaderSplitClass,
    cardTitleClass,
    iconTileClass,
    successIconTileClass,
} from './styles';
import { cn } from '../ui/cn';

export interface AccountCardProps {
    readonly icon: SymbolName;
    readonly title: string;
    readonly description?: ReactNode | undefined;
    /** Success-tinted icon tile, as on the enabled two-step verification card. */
    readonly tone?: 'primary' | 'success' | undefined;
    /** A control or readout at the end of the header: a count, a status pill. */
    readonly action?: ReactNode;
    readonly className?: string | undefined;
    readonly children?: ReactNode;
}

/**
 * A Stitch account card: the rounded surface, the icon-tile header with title and optional
 * description, an optional trailing readout/action and the body below the header divider.
 */
export function AccountCard({
    icon,
    title,
    description,
    tone = 'primary',
    action,
    className,
    children,
}: AccountCardProps) {
    const headingId = useId();

    return (
        <section className={cn(cardClass, className)} aria-labelledby={headingId} data-plasma-card=''>
            <div className={action === undefined ? cardHeaderClass : cardHeaderSplitClass}>
                <div className='flex min-w-0 items-center gap-md'>
                    <span className={tone === 'success' ? successIconTileClass : iconTileClass} aria-hidden='true'>
                        <Icon name={icon} className='text-title-md' />
                    </span>
                    <div className='min-w-0'>
                        <h2 id={headingId} className={cardTitleClass}>
                            {title}
                        </h2>
                        {description !== undefined && <p className={cardDescriptionClass}>{description}</p>}
                    </div>
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}
