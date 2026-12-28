import type { ScheduleCron } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';

const FIELDS = [
    ['minute', 'cron_minute_short'],
    ['hour', 'cron_hour_short'],
    ['dayOfMonth', 'cron_day_month_short'],
    ['month', 'cron_month_short'],
    ['dayOfWeek', 'cron_day_week_short'],
] as const;

/** The five cron fields of a schedule as the Stitch list and detail draw them: value over label. */
export function ScheduleCronCells({ cron }: { readonly cron: ScheduleCron }) {
    const { t } = useT('schedules');

    return (
        <dl className='grid grid-cols-5 gap-md text-center'>
            {FIELDS.map(([field, label]) => (
                <div
                    key={field}
                    className='flex min-w-0 flex-col-reverse rounded-sm border border-light-outline/60 bg-light-surface-container-high/50 px-sm py-xs dark:border-dark-outline/60 dark:bg-dark-surface-container-high/50'
                >
                    <dt className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t(label)}
                    </dt>
                    <dd className='break-all font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface'>
                        {cron[field]}
                    </dd>
                </div>
            ))}
        </dl>
    );
}
