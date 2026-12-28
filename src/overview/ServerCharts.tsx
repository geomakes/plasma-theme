import { useId, type ReactNode } from 'react';
import { bytesToString } from '@pterodactyl/sdk';
import { type ServerGraphPoint, type ServerNetworkPoint, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { usePlasmaSettings } from '../core/themeSettings';
import { Icon } from '../icons';
import { useServerPresentation } from './serverPresentation';
import { cn } from '../ui/cn';
import { visibleGraphs, type LiveGraph } from './liveGraphs';

/*
 * `server.graphs`: one model, two Stitch presentations. On the dashboard it draws three
 * performance cards; inside the console it draws the compact Live usage card. Both plot the
 * model's rolling samples (no invented numbers), name their window, and show an offline or
 * no-data state instead of a flat zero line.
 */

const VIEW_WIDTH = 300;
const VIEW_HEIGHT = 90;
const VERTICAL_PAD = 6;

const CPU_COLOR = 'text-light-primary dark:text-dark-primary';
const MEMORY_COLOR = 'text-light-secondary dark:text-dark-secondary';
const INBOUND_COLOR = 'text-light-success dark:text-dark-success';
const OUTBOUND_COLOR = 'text-light-warning dark:text-dark-warning';
const PRIMARY_VALUE_COLOR = 'text-light-primary dark:text-dark-primary-text';
const MEMORY_VALUE_COLOR = 'text-light-secondary dark:text-dark-secondary';

type Fill = 'gradient' | 'tint' | 'none';

interface Plot {
    readonly x: number;
    readonly y: number;
}

interface Line {
    readonly plots: readonly Plot[];
    readonly line: string;
    readonly area: string;
}

interface ChartSeries {
    readonly key: string;
    readonly points: readonly ServerGraphPoint[];
    readonly colorClass: string;
    readonly fill: Fill;
}

interface NetworkSeries {
    readonly key: string;
    readonly points: readonly ServerNetworkPoint[];
    readonly valueOf: (point: ServerNetworkPoint) => number | null;
    readonly colorClass: string;
}

function isFiniteValue(value: number | null | undefined): value is number {
    return value !== null && value !== undefined && Number.isFinite(value);
}

/** The vertical ceiling: the limit when there is one, else 10% above the observed maximum. */
function chartMax(values: readonly number[], limit: number): number {
    if (limit > 0 && Number.isFinite(limit)) return limit;
    let maximum = 0;
    for (const value of values) {
        if (Number.isFinite(value) && value > maximum) maximum = value;
    }
    const ceiling = maximum > 0 ? maximum * 1.1 : 1;

    return Number.isFinite(ceiling) && ceiling > 0 ? ceiling : 1;
}

function buildLine<T extends { readonly t: number }>(
    points: readonly T[],
    valueOf: (point: T) => number | null,
    max: number
): Line | null {
    const valid: { readonly t: number; readonly value: number }[] = [];
    for (const point of points) {
        const value = valueOf(point);
        if (isFiniteValue(value)) valid.push({ t: point.t, value });
    }
    const first = valid[0];
    const last = valid.at(-1);
    if (first === undefined || last === undefined) return null;

    const span = last.t - first.t;
    const plots = valid.map((point) => {
        const ratio = Math.min(1, Math.max(0, point.value / max));

        return {
            x: span > 0 ? ((point.t - first.t) / span) * VIEW_WIDTH : VIEW_WIDTH / 2,
            y: VERTICAL_PAD + (1 - ratio) * (VIEW_HEIGHT - VERTICAL_PAD * 2),
        };
    });
    const firstPlot = plots[0];
    const lastPlot = plots.at(-1);
    if (firstPlot === undefined || lastPlot === undefined) return null;

    const line = plots
        .map((plot, index) => `${index === 0 ? 'M' : 'L'}${plot.x.toFixed(2)} ${plot.y.toFixed(2)}`)
        .join(' ');
    const area = `${line} L${lastPlot.x.toFixed(2)} ${VIEW_HEIGHT} L${firstPlot.x.toFixed(2)} ${VIEW_HEIGHT} Z`;

    return { plots, line, area };
}

function Sparkline({
    series,
    network,
    max,
    grid = false,
}: {
    readonly series?: readonly ChartSeries[];
    readonly network?: { readonly series: readonly NetworkSeries[]; readonly max: number };
    readonly max?: number;
    readonly grid?: boolean;
}) {
    const gradientPrefix = `plasma-chart-${useId().replaceAll(':', '')}`;

    return (
        <svg
            viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
            className='h-full w-full overflow-visible'
            preserveAspectRatio='none'
            aria-hidden='true'
            focusable='false'
        >
            {grid && (
                <g
                    className='text-light-outline opacity-60 dark:text-dark-outline'
                    stroke='currentColor'
                    strokeWidth='1'
                >
                    <line x1='0' y1='22.5' x2={VIEW_WIDTH} y2='22.5' />
                    <line x1='0' y1='45' x2={VIEW_WIDTH} y2='45' />
                    <line x1='0' y1='67.5' x2={VIEW_WIDTH} y2='67.5' />
                </g>
            )}
            {series?.map((one, index) => {
                const line = buildLine(one.points, (point) => point.value, max ?? 1);
                if (line === null) return null;
                const gradientId = `${gradientPrefix}-${index}`;
                const single = line.plots.length === 1 ? line.plots[0] : undefined;

                return (
                    <g key={one.key} className={one.colorClass}>
                        {one.fill !== 'none' && (
                            <>
                                {one.fill === 'gradient' && (
                                    <defs>
                                        <linearGradient id={gradientId} x1='0' y1='0' x2='0' y2='1'>
                                            <stop offset='0%' stopColor='currentColor' stopOpacity='0.35' />
                                            <stop offset='100%' stopColor='currentColor' stopOpacity='0' />
                                        </linearGradient>
                                    </defs>
                                )}
                                <path
                                    d={line.area}
                                    fill={one.fill === 'gradient' ? `url(#${gradientId})` : 'currentColor'}
                                    fillOpacity={one.fill === 'tint' ? 0.14 : 1}
                                />
                            </>
                        )}
                        {single !== undefined ? (
                            <circle cx={single.x.toFixed(2)} cy={single.y.toFixed(2)} r='2.5' fill='currentColor' />
                        ) : (
                            <path
                                d={line.line}
                                fill='none'
                                stroke='currentColor'
                                strokeWidth='2'
                                vectorEffect='non-scaling-stroke'
                                strokeLinecap='round'
                                strokeLinejoin='round'
                            />
                        )}
                    </g>
                );
            })}
            {network?.series.map((one) => {
                const line = buildLine(one.points, one.valueOf, network.max);
                if (line === null) return null;
                const single = line.plots.length === 1 ? line.plots[0] : undefined;

                return (
                    <g key={one.key} className={one.colorClass}>
                        {single !== undefined ? (
                            <circle cx={single.x.toFixed(2)} cy={single.y.toFixed(2)} r='2.5' fill='currentColor' />
                        ) : (
                            <path
                                d={line.line}
                                fill='none'
                                stroke='currentColor'
                                strokeWidth='2'
                                vectorEffect='non-scaling-stroke'
                                strokeLinecap='round'
                                strokeLinejoin='round'
                            />
                        )}
                    </g>
                );
            })}
        </svg>
    );
}

function latestValue(points: readonly ServerGraphPoint[]): number | null {
    for (let index = points.length - 1; index >= 0; index -= 1) {
        const value = points[index]?.value;
        if (isFiniteValue(value)) return value;
    }

    return null;
}

function latestNetwork(points: readonly ServerNetworkPoint[], key: 'rx' | 'tx'): number | null {
    for (let index = points.length - 1; index >= 0; index -= 1) {
        const value = points[index]?.[key];
        if (isFiniteValue(value)) return value;
    }

    return null;
}

function valuesOf(points: readonly ServerGraphPoint[]): number[] {
    const values: number[] = [];
    for (const point of points) {
        if (isFiniteValue(point.value)) values.push(point.value);
    }

    return values;
}

function networkValues(points: readonly ServerNetworkPoint[]): number[] {
    const values: number[] = [];
    for (const point of points) {
        if (isFiniteValue(point.rx)) values.push(point.rx);
        if (isFiniteValue(point.tx)) values.push(point.tx);
    }

    return values;
}

function networkMax(points: readonly ServerNetworkPoint[]): number {
    return chartMax(networkValues(points), 0);
}

function emptyMessage(live: boolean, t: (key: string) => string): string {
    return live ? t('chart_no_data') : t('chart_offline');
}

function ChartFrame({ children }: { readonly children: ReactNode }) {
    return (
        <div className='flex h-36 w-full items-end rounded border border-light-outline bg-light-surface-container-high/40 p-sm dark:border-dark-outline dark:bg-terminal'>
            {children}
        </div>
    );
}

function EmptyPlot({ label }: { readonly label: string }) {
    return (
        <p className='flex h-full w-full items-center justify-center text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
            {label}
        </p>
    );
}

function DashboardCharts({ model, className }: ViewProps<'server.graphs'>) {
    const { t } = useT('server_dashboard');
    const seconds = Math.max(0, Math.round(model.windowMs / 1000));
    const cpuValues = valuesOf(model.cpu.points);
    const memoryValues = valuesOf(model.memory.points);
    const cpuLatest = latestValue(model.cpu.points);
    const memoryLatest = latestValue(model.memory.points);
    const rxLatest = latestNetwork(model.network.points, 'rx');
    const txLatest = latestNetwork(model.network.points, 'tx');
    const cpuMax = chartMax(cpuValues, model.cpu.limit);
    const memoryMax = chartMax(memoryValues, model.memory.limit);
    const networkCeiling = networkMax(model.network.points);
    const cpuEmpty = emptyMessage(model.live, t);
    const memoryEmpty = emptyMessage(model.live, t);
    const networkEmpty = emptyMessage(model.live, t);
    const cpuLimit = model.cpu.limit > 0 ? t('chart_limit', { limit: `${model.cpu.limit}%` }) : t('chart_no_cpu_limit');
    const memoryLimit =
        model.memory.limit > 0 ? t('chart_limit', { limit: `${model.memory.limit} MiB` }) : t('chart_no_memory_limit');

    return (
        <section
            className={cn('grid grid-cols-1 gap-md lg:grid-cols-3', className)}
            aria-label={t('charts_label')}
            data-plasma-charts=''
            data-plasma-chart-variant='cards'
        >
            <article
                className='plasma-chart-card flex flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'
                data-plasma-chart='cpu'
            >
                <div className='flex items-center justify-between gap-sm'>
                    <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t('chart_cpu')}
                    </h2>
                    <span className={cn('font-mono text-mono-sm tabular-nums', PRIMARY_VALUE_COLOR)}>
                        {cpuLatest === null ? '—' : `${cpuLatest.toFixed(2)}%`}
                    </span>
                </div>
                <ChartFrame>
                    {cpuValues.length === 0 ? (
                        <EmptyPlot label={cpuEmpty} />
                    ) : (
                        <Sparkline
                            series={[{ key: 'cpu', points: model.cpu.points, colorClass: CPU_COLOR, fill: 'gradient' }]}
                            max={cpuMax}
                            grid
                        />
                    )}
                </ChartFrame>
                <p className='sr-only'>{t('chart_summary_cpu', { seconds, limit: cpuLimit })}</p>
            </article>

            <article
                className='plasma-chart-card flex flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'
                data-plasma-chart='memory'
            >
                <div className='flex items-center justify-between gap-sm'>
                    <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t('chart_memory')}
                    </h2>
                    <span className={cn('font-mono text-mono-sm tabular-nums', MEMORY_VALUE_COLOR)}>
                        {memoryLatest === null ? '—' : bytesToString(memoryLatest * 1024 ** 2)}
                    </span>
                </div>
                <ChartFrame>
                    {memoryValues.length === 0 ? (
                        <EmptyPlot label={memoryEmpty} />
                    ) : (
                        <Sparkline
                            series={[
                                {
                                    key: 'memory',
                                    points: model.memory.points,
                                    colorClass: MEMORY_COLOR,
                                    fill: 'gradient',
                                },
                            ]}
                            max={memoryMax}
                            grid
                        />
                    )}
                </ChartFrame>
                <p className='sr-only'>{t('chart_summary_memory', { seconds, limit: memoryLimit })}</p>
            </article>

            <article
                className='plasma-chart-card flex flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'
                data-plasma-chart='network'
            >
                <div className='flex flex-wrap items-center justify-between gap-sm'>
                    <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        {t('chart_network')}
                    </h2>
                    <div className='flex items-center gap-md font-mono text-mono-sm tabular-nums'>
                        <span className={cn('inline-flex items-center gap-xs', INBOUND_COLOR)}>
                            <Icon name='arrow_downward' className='text-body-sm' />
                            <span className='sr-only'>{t('chart_inbound')}</span>
                            <span>{rxLatest === null ? '—' : bytesToString(rxLatest)}</span>
                        </span>
                        <span className={cn('inline-flex items-center gap-xs', OUTBOUND_COLOR)}>
                            <Icon name='arrow_upward' className='text-body-sm' />
                            <span className='sr-only'>{t('chart_outbound')}</span>
                            <span>{txLatest === null ? '—' : bytesToString(txLatest)}</span>
                        </span>
                    </div>
                </div>
                <ChartFrame>
                    {rxLatest === null && txLatest === null ? (
                        <EmptyPlot label={networkEmpty} />
                    ) : (
                        <Sparkline
                            network={{
                                max: networkCeiling,
                                series: [
                                    {
                                        key: 'inbound',
                                        points: model.network.points,
                                        valueOf: (point) => point.rx,
                                        colorClass: INBOUND_COLOR,
                                    },
                                    {
                                        key: 'outbound',
                                        points: model.network.points,
                                        valueOf: (point) => point.tx,
                                        colorClass: OUTBOUND_COLOR,
                                    },
                                ],
                            }}
                            grid
                        />
                    )}
                </ChartFrame>
                <p className='sr-only'>{t('chart_summary_network', { seconds })}</p>
            </article>
        </section>
    );
}

function LiveRow({
    label,
    value,
    children,
}: {
    readonly label: string;
    readonly value: ReactNode;
    readonly children: ReactNode;
}) {
    return (
        <div className='flex min-h-0 flex-1 flex-col gap-xs'>
            <div className='flex shrink-0 items-center justify-between gap-sm'>
                <span className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {label}
                </span>
                <span className='font-mono text-mono-sm tabular-nums'>{value}</span>
            </div>
            <div className='flex min-h-16 w-full flex-1 flex-col'>{children}</div>
        </div>
    );
}

function LiveEmptyPlot() {
    return (
        <div className='flex min-h-16 w-full flex-1 items-center justify-center font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
            —
        </div>
    );
}

function LiveUsage({ model, className }: ViewProps<'server.graphs'>) {
    const { t } = useT('console');
    const { live_usage_graphs: liveGraphs } = usePlasmaSettings();
    const { t: tChart } = useT('server_dashboard');
    const seconds = Math.max(0, Math.round(model.windowMs / 1000));
    const cpuValues = valuesOf(model.cpu.points);
    const memoryValues = valuesOf(model.memory.points);
    const rxLatest = latestNetwork(model.network.points, 'rx');
    const txLatest = latestNetwork(model.network.points, 'tx');
    const cpuLatest = latestValue(model.cpu.points);
    const memoryLatest = latestValue(model.memory.points);
    const anyData = cpuValues.length > 0 || memoryValues.length > 0 || rxLatest !== null || txLatest !== null;
    const cpuMax = chartMax(cpuValues, model.cpu.limit);
    const memoryMax = chartMax(memoryValues, model.memory.limit);
    const networkCeiling = networkMax(model.network.points);
    const rows: Record<LiveGraph, ReactNode> = {
        cpu: (
            <LiveRow
                key='cpu'
                label={tChart('chart_cpu')}
                value={
                    <span className={PRIMARY_VALUE_COLOR}>{cpuLatest === null ? '—' : `${cpuLatest.toFixed(1)}%`}</span>
                }
            >
                {cpuValues.length === 0 ? (
                    <LiveEmptyPlot />
                ) : (
                    <Sparkline
                        series={[{ key: 'cpu', points: model.cpu.points, colorClass: CPU_COLOR, fill: 'tint' }]}
                        max={cpuMax}
                    />
                )}
            </LiveRow>
        ),
        memory: (
            <LiveRow
                key='memory'
                label={tChart('chart_memory')}
                value={
                    <span className={MEMORY_VALUE_COLOR}>
                        {memoryLatest === null ? '—' : bytesToString(memoryLatest * 1024 ** 2)}
                    </span>
                }
            >
                {memoryValues.length === 0 ? (
                    <LiveEmptyPlot />
                ) : (
                    <Sparkline
                        series={[
                            {
                                key: 'memory',
                                points: model.memory.points,
                                colorClass: MEMORY_COLOR,
                                fill: 'tint',
                            },
                        ]}
                        max={memoryMax}
                    />
                )}
            </LiveRow>
        ),
        network: (
            <LiveRow
                key='network'
                label={tChart('chart_network')}
                value={
                    <span className='inline-flex items-center gap-md'>
                        <span className={cn('inline-flex items-center gap-xs', INBOUND_COLOR)}>
                            <Icon name='arrow_downward' className='text-body-sm' />
                            <span className='sr-only'>{tChart('chart_inbound')}</span>
                            <span>{rxLatest === null ? '—' : bytesToString(rxLatest)}</span>
                        </span>
                        <span className={cn('inline-flex items-center gap-xs', OUTBOUND_COLOR)}>
                            <Icon name='arrow_upward' className='text-body-sm' />
                            <span className='sr-only'>{tChart('chart_outbound')}</span>
                            <span>{txLatest === null ? '—' : bytesToString(txLatest)}</span>
                        </span>
                    </span>
                }
            >
                {rxLatest === null && txLatest === null ? (
                    <LiveEmptyPlot />
                ) : (
                    <Sparkline
                        network={{
                            max: networkCeiling,
                            series: [
                                {
                                    key: 'inbound',
                                    points: model.network.points,
                                    valueOf: (point) => point.rx,
                                    colorClass: INBOUND_COLOR,
                                },
                                {
                                    key: 'outbound',
                                    points: model.network.points,
                                    valueOf: (point) => point.tx,
                                    colorClass: OUTBOUND_COLOR,
                                },
                            ],
                        }}
                    />
                )}
            </LiveRow>
        ),
    };

    return (
        <article
            className={cn(
                'flex h-full min-h-0 flex-col justify-between gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container',
                className
            )}
            data-plasma-charts=''
            data-plasma-chart-variant='live'
        >
            <header className='flex shrink-0 items-center justify-between gap-sm'>
                <h2 className='font-title text-title-md text-light-on-surface dark:text-dark-on-surface'>
                    {t('live_usage')}
                </h2>
                <span className='font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('live_window', { seconds })}
                </span>
            </header>
            {!anyData ? (
                <p className='flex min-h-48 flex-1 items-center justify-center text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {emptyMessage(model.live, tChart)}
                </p>
            ) : (
                visibleGraphs(liveGraphs).map((key) => rows[key])
            )}
        </article>
    );
}

export default function ServerCharts(props: ViewProps<'server.graphs'>) {
    const presentation = useServerPresentation('dashboard');

    return presentation === 'console' ? <LiveUsage {...props} /> : <DashboardCharts {...props} />;
}
