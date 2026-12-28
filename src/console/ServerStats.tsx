import type { ReactNode } from 'react';
import { bytesToString } from '@pterodactyl/sdk';
import type { ServerStatMetric, ViewProps } from '@pterodactyl/sdk/theme';
import { usePlasmaSettings } from '../core/themeSettings';
import { useT } from '../i18n';
import { Icon, type SymbolName } from '../icons';
import { CopyValueButton } from '../overview/CopyValueButton';
import { isOffline } from '../overview/serverState';
import { useServerPresentation } from '../overview/serverPresentation';
import { PlayerCount } from './PlayerCount';
import { usePublishRamUsage } from './ramUsage';
import { cn } from '../ui/cn';
import { useCurrentServer } from '../core/panelHost';

/*
 * `server.stats`: the same usage model drawn as the Stitch dashboard's four resource cards or
 * as the console's five-tile row. Offline readings stay "Offline" (disk and address remain real);
 * alarms recolour the meter/value instead of being hidden, and the memory reading feeds the RAM
 * upgrade alert in both presentations.
 */

type StatTone = 'primary' | 'secondary' | 'warning' | 'success' | 'danger';

interface ToneClasses {
    readonly icon: string;
    readonly fill: string;
    readonly value: string;
}

const TONES: Record<StatTone, ToneClasses> = {
    primary: {
        icon: 'bg-light-primary/15 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary-text',
        fill: 'bg-light-primary dark:bg-dark-primary',
        value: 'text-light-primary dark:text-dark-primary-text',
    },
    secondary: {
        icon: 'bg-light-secondary/15 text-light-secondary dark:bg-dark-secondary/15 dark:text-dark-secondary',
        fill: 'bg-light-secondary dark:bg-dark-secondary',
        value: 'text-light-secondary dark:text-dark-secondary',
    },
    warning: {
        icon: 'bg-light-warning/15 text-light-warning dark:bg-dark-warning/15 dark:text-dark-warning',
        fill: 'bg-light-warning dark:bg-dark-warning',
        value: 'text-light-warning dark:text-dark-warning',
    },
    success: {
        icon: 'bg-light-success/15 text-light-success dark:bg-dark-success/15 dark:text-dark-success',
        fill: 'bg-light-success dark:bg-dark-success',
        value: 'text-light-success dark:text-dark-success',
    },
    danger: {
        icon: 'bg-light-error/15 text-light-error dark:bg-dark-error/15 dark:text-dark-error',
        fill: 'bg-light-error dark:bg-dark-error',
        value: 'text-light-error dark:text-dark-error',
    },
};

function alarmTone(alarm: ServerStatMetric['alarm']): StatTone | null {
    if (alarm === 'danger') return 'danger';
    if (alarm === 'warning') return 'warning';

    return null;
}

function percentOf(metric: ServerStatMetric): number | null {
    if (metric.limit <= 0) return null;

    return Math.min(100, Math.max(0, (metric.value / metric.limit) * 100));
}

function percentText(metric: ServerStatMetric): string {
    return `${metric.value.toFixed(2)}%`;
}

function Meter({
    label,
    percent,
    fillClass,
    className,
}: {
    readonly label: string;
    readonly percent: number;
    readonly fillClass: string;
    readonly className: string;
}) {
    return (
        <div
            role='meter'
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(percent)}
            className={cn(
                'w-full overflow-hidden rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high',
                className
            )}
        >
            <div className={cn('h-full rounded-full', fillClass)} style={{ width: `${percent}%` }} />
        </div>
    );
}

interface DashboardCardProps {
    readonly stat: string;
    readonly icon: SymbolName;
    readonly label: string;
    readonly tone: StatTone;
    readonly alarm?: ServerStatMetric['alarm'];
    readonly meterLabel?: string;
    readonly meter?: number | null;
    readonly value: ReactNode;
    readonly limit?: ReactNode;
}

function DashboardCard({ stat, icon, label, tone, alarm, meterLabel, meter, value, limit }: DashboardCardProps) {
    const alarmClass = alarmTone(alarm ?? null);
    const classes = TONES[alarmClass ?? tone];

    return (
        <article
            className='plasma-stat flex flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'
            data-plasma-stat={stat}
            data-plasma-alarm={alarm ?? undefined}
        >
            <div className='flex items-center justify-between gap-sm'>
                <span className='font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {label}
                </span>
                <span
                    className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded', classes.icon)}
                    aria-hidden='true'
                >
                    <Icon name={icon} className='text-title-md' />
                </span>
            </div>
            <div className='flex flex-wrap items-baseline gap-xs'>
                <span
                    className={cn(
                        'font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface',
                        alarm !== null && alarm !== undefined ? classes.value : null
                    )}
                >
                    {value}
                </span>
                {limit !== undefined && (
                    <span className='font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {limit}
                    </span>
                )}
            </div>
            {meter !== undefined && meter !== null && meterLabel !== undefined && (
                <Meter label={meterLabel} percent={meter} fillClass={classes.fill} className='h-1.5' />
            )}
        </article>
    );
}

interface ConsoleMetricTileProps {
    readonly stat: string;
    readonly label: string;
    readonly className: string;
    readonly tone: StatTone;
    readonly alarm?: ServerStatMetric['alarm'];
    readonly meterLabel: string;
    readonly meter: number | null;
    readonly value: string;
    readonly limit: string;
}

function ConsoleMetricTile({
    stat,
    label,
    className,
    tone,
    alarm,
    meterLabel,
    meter,
    value,
    limit,
}: ConsoleMetricTileProps) {
    const classes = TONES[alarmTone(alarm ?? null) ?? tone];

    return (
        <article
            className={cn(
                'plasma-stat flex flex-col justify-between gap-xs rounded-lg border border-light-outline bg-light-surface-container p-md dark:border-dark-outline dark:bg-dark-surface-container',
                className
            )}
            data-plasma-stat={stat}
            data-plasma-alarm={alarm ?? undefined}
        >
            <span className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {label}
            </span>
            <div className='flex flex-col gap-xs'>
                <div className='flex flex-wrap items-baseline gap-xs'>
                    <span
                        className={cn(
                            'font-mono text-headline-md tabular-nums text-light-on-surface dark:text-dark-on-surface',
                            alarm !== null && alarm !== undefined ? classes.value : null
                        )}
                    >
                        {value}
                    </span>
                    <span className='font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {limit}
                    </span>
                </div>
                {meter !== null ? (
                    <Meter label={meterLabel} percent={meter} fillClass={classes.fill} className='h-1' />
                ) : (
                    <span className='h-1 w-full' aria-hidden='true' />
                )}
            </div>
        </article>
    );
}

function DashboardStats({ model, className, statCard }: ViewProps<'server.stats'> & { readonly statCard: string }) {
    const { t } = useT('server_dashboard');
    const offline = isOffline(model.state);
    const cpuLimit = model.cpu.limit > 0 ? `/ ${model.cpu.limit}%` : `/ ${t('unlimited')}`;
    const memoryLimit = model.memory.limit > 0 ? `/ ${bytesToString(model.memory.limit)}` : `/ ${t('unlimited')}`;
    const diskLimit = model.disk.limit > 0 ? `/ ${bytesToString(model.disk.limit)}` : `/ ${t('unlimited')}`;

    return (
        <section
            className={cn('grid grid-cols-1 gap-md sm:grid-cols-2 xl:grid-cols-4', className)}
            aria-label={t('stats_label')}
            data-plasma-stat-card={statCard}
            data-plasma-stats='dashboard'
            data-plasma-state={model.state ?? 'none'}
        >
            <DashboardCard
                stat='cpu'
                icon='memory'
                label={t('cpu')}
                tone='primary'
                alarm={offline ? null : model.cpu.alarm}
                meterLabel={t('usage_label', { metric: t('cpu') })}
                meter={offline ? null : percentOf(model.cpu)}
                value={offline ? t('offline') : percentText(model.cpu)}
                limit={offline ? undefined : cpuLimit}
            />
            <DashboardCard
                stat='memory'
                icon='developer_board'
                label={t('memory')}
                tone='secondary'
                alarm={offline ? null : model.memory.alarm}
                meterLabel={t('usage_label', { metric: t('memory') })}
                meter={offline ? null : percentOf(model.memory)}
                value={offline ? t('offline') : bytesToString(model.memory.value)}
                limit={offline ? undefined : memoryLimit}
            />
            <DashboardCard
                stat='disk'
                icon='hard_drive'
                label={t('disk')}
                tone='warning'
                alarm={model.disk.alarm}
                meterLabel={t('usage_label', { metric: t('disk') })}
                meter={percentOf(model.disk)}
                value={bytesToString(model.disk.value)}
                limit={diskLimit}
            />
            <article
                className='plasma-stat flex flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'
                data-plasma-stat='address'
            >
                <div className='flex items-center justify-between gap-sm'>
                    <span className='font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('address')}
                    </span>
                    <span
                        className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded', TONES.success.icon)}
                        aria-hidden='true'
                    >
                        <Icon name='public' className='text-title-md' />
                    </span>
                </div>
                <div className='flex items-center justify-between gap-sm'>
                    <span
                        className={cn(
                            'min-w-0 break-all font-mono text-title-md text-light-on-surface dark:text-dark-on-surface',
                            model.address === null &&
                                'font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        )}
                    >
                        {model.address ?? t('no_address')}
                    </span>
                    {model.address !== null && (
                        <CopyValueButton
                            value={model.address}
                            label={t('copy_address_label')}
                            copiedMessage={t('copy_success')}
                            failedMessage={t('copy_failed')}
                            className='bg-light-surface-container-high dark:bg-dark-surface-container-high'
                        />
                    )}
                </div>
            </article>
        </section>
    );
}

function ConsoleStats({ model, className, statCard }: ViewProps<'server.stats'> & { readonly statCard: string }) {
    const { t } = useT('console');
    const server = useCurrentServer();
    const offline = isOffline(model.state);
    const address = model.address;
    const cpuLimit = model.cpu.limit > 0 ? `/ ${model.cpu.limit}%` : `/ ${t('unlimited')}`;
    const memoryLimit = model.memory.limit > 0 ? `/ ${bytesToString(model.memory.limit)}` : `/ ${t('unlimited')}`;
    const diskLimit = model.disk.limit > 0 ? `/ ${bytesToString(model.disk.limit)}` : `/ ${t('unlimited')}`;

    return (
        <section
            className={cn('grid shrink-0 grid-cols-1 items-stretch gap-md sm:grid-cols-2 lg:grid-cols-12', className)}
            aria-label={t('stats_label')}
            data-plasma-stat-card={statCard}
            data-plasma-stats='console'
            data-plasma-state={model.state ?? 'none'}
        >
            <article
                className='plasma-stat flex flex-col justify-between gap-xs rounded-lg border border-light-outline bg-light-surface-container p-md dark:border-dark-outline dark:bg-dark-surface-container lg:col-span-3'
                data-plasma-stat='address'
            >
                <div className='flex items-center justify-between gap-sm'>
                    <span className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('address')}
                    </span>
                    {address !== null && (
                        <CopyValueButton
                            value={address}
                            label={t('copy_address_label')}
                            copiedMessage={t('copy_success')}
                            failedMessage={t('copy_failed')}
                        />
                    )}
                </div>
                <div className='flex items-baseline justify-between gap-sm'>
                    <span
                        className={cn(
                            'break-all font-mono text-title-md tabular-nums text-light-on-surface dark:text-dark-on-surface',
                            address === null &&
                                'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        )}
                    >
                        {address ?? t('no_address')}
                    </span>
                </div>
            </article>

            <ConsoleMetricTile
                stat='cpu'
                label={t('cpu')}
                className='lg:col-span-2'
                tone='primary'
                alarm={offline ? null : model.cpu.alarm}
                meterLabel={t('usage_label', { metric: t('cpu') })}
                meter={offline ? null : percentOf(model.cpu)}
                value={offline ? t('offline') : percentText(model.cpu)}
                limit={offline ? '' : cpuLimit}
            />
            <ConsoleMetricTile
                stat='memory'
                label={t('memory')}
                className='lg:col-span-3'
                tone='secondary'
                alarm={offline ? null : model.memory.alarm}
                meterLabel={t('usage_label', { metric: t('memory') })}
                meter={offline ? null : percentOf(model.memory)}
                value={offline ? t('offline') : bytesToString(model.memory.value)}
                limit={offline ? '' : memoryLimit}
            />
            <ConsoleMetricTile
                stat='disk'
                label={t('disk')}
                className='lg:col-span-2'
                tone='warning'
                alarm={model.disk.alarm}
                meterLabel={t('usage_label', { metric: t('disk') })}
                meter={percentOf(model.disk)}
                value={bytesToString(model.disk.value)}
                limit={diskLimit}
            />

            <article
                className='plasma-stat flex flex-col justify-between gap-xs rounded-lg border border-light-outline bg-light-surface-container p-md dark:border-dark-outline dark:bg-dark-surface-container lg:col-span-2'
                data-plasma-stat='network'
            >
                <span className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('network')}
                </span>
                <div className='flex flex-col gap-xs'>
                    <div className='flex items-center justify-between gap-xs'>
                        <span className='inline-flex items-center gap-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            <Icon
                                name='arrow_downward'
                                className='text-body-sm text-light-primary dark:text-dark-primary'
                            />
                            <span>{t('network_in')}</span>
                        </span>
                        <span className='font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface'>
                            {offline ? t('offline') : bytesToString(model.network.rx)}
                        </span>
                    </div>
                    <div className='flex items-center justify-between gap-xs'>
                        <span className='inline-flex items-center gap-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            <Icon
                                name='arrow_upward'
                                className='text-body-sm text-light-warning dark:text-dark-warning'
                            />
                            <span>{t('network_out')}</span>
                        </span>
                        <span className='font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface'>
                            {offline ? t('offline') : bytesToString(model.network.tx)}
                        </span>
                    </div>
                </div>
            </article>

            <PlayerCount address={address ?? ''} tags={server?.attributes.egg_tags ?? []} variant='stat' />
        </section>
    );
}

export function ServerStats(props: ViewProps<'server.stats'>) {
    const settings = usePlasmaSettings();
    const presentation = useServerPresentation('console');
    const offline = isOffline(props.model.state);
    usePublishRamUsage(offline ? null : props.model.memory);

    // stat_tiles: the Stitch "5-Tile Stat Row" toggle (on by default).
    if (!settings.stat_tiles) return null;

    return presentation === 'dashboard' ? (
        <DashboardStats {...props} statCard={settings.stat_card} />
    ) : (
        <ConsoleStats {...props} statCard={settings.stat_card} />
    );
}

export default ServerStats;
