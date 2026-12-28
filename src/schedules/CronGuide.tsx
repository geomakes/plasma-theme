import { useId, useState } from 'react';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { cn } from '../ui/cn';

const GUIDE = [
    { token: '*', key: 'guide_any' },
    { token: '*/5', key: 'guide_step' },
    { token: '0', key: 'guide_at_zero' },
    { token: '1-5', key: 'guide_range' },
    { token: '1,15', key: 'guide_list' },
] as const;

/** The five cron examples of the Stitch guide, as a grid. */
export function CronGuideEntries({ className }: { readonly className?: string }) {
    const { t } = useT('schedules');

    return (
        <div className={cn('grid grid-cols-2 gap-md font-mono text-mono-sm sm:grid-cols-5', className)}>
            {GUIDE.map((entry) => (
                <div key={entry.token} className='flex min-w-0 flex-wrap items-baseline gap-xs'>
                    <span className='whitespace-nowrap text-light-primary dark:text-dark-primary-text'>
                        {entry.token}
                    </span>
                    <span className='text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t(entry.key)}
                    </span>
                </div>
            ))}
        </div>
    );
}

/** The collapsible cron guide card at the top of the schedule list. */
export function CronGuideCard() {
    const { t } = useT('schedules');
    const [open, setOpen] = useState(false);
    const bodyId = useId();

    return (
        <div className='overflow-hidden rounded-lg border border-light-outline bg-light-surface-container dark:border-dark-outline dark:bg-dark-surface-container'>
            <button
                type='button'
                aria-expanded={open}
                aria-controls={bodyId}
                onClick={() => setOpen((shown) => !shown)}
                className='flex w-full items-center justify-between gap-md px-lg py-md text-left transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high/40 dark:hover:bg-dark-surface-container-high/40'
            >
                <span className='flex items-center gap-sm'>
                    <Icon
                        name='help_outline'
                        className='text-title-md text-light-primary dark:text-dark-primary-text'
                    />
                    <span className='font-label text-label-lg text-light-on-surface dark:text-dark-on-surface'>
                        {t('guide_title')}
                    </span>
                </span>
                <Icon
                    name='expand_more'
                    className={cn(
                        'text-title-md text-light-on-surface-variant transition-transform duration-state-change ease-state-change dark:text-dark-on-surface-variant',
                        open && 'rotate-180'
                    )}
                />
            </button>
            {open && (
                <div
                    id={bodyId}
                    className='border-t border-light-outline/60 px-lg pb-md pt-xs dark:border-dark-outline/60'
                >
                    <CronGuideEntries className='mt-sm' />
                </div>
            )}
        </div>
    );
}
