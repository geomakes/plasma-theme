import { useState, type ReactNode } from 'react';
import { FolderInput, FolderOpen, Settings, Terminal } from 'lucide-react';
import { DropdownMenu, bytesToString } from '@pterodactyl/sdk';
import type { ServerCardModel, ServerCardState, ServerStatMetric, ViewProps } from '@pterodactyl/sdk/theme';
import { usePlasmaSettings } from '../core/themeSettings';
import { useT } from '../i18n';
import { Icon, type SymbolName } from '../icons';
import { Skeleton } from '../ui/Skeleton';
import { useDashboardRowActions } from './dashboardContext';
import { useEggImages } from './dashboardApi';
import { eggUuidOf, safeImageUrl } from './eggImage';
import { canUseFiles, canUseSettings } from './serverAccess';
import { cardStatus, type StatusTone } from './serverStatus';
import { PlayerCount } from '../console/PlayerCount';
import { cn } from '../ui/cn';
import { PanelLink, Slot, View } from '../core/panelHost';

/*
 * `dashboard.serverCard`: the Stitch minimal card. Egg artwork (only when the egg-images map has
 * an image for the server's egg) fades under a surface scrim; the title opens the console; the
 * status pill, three metrics with alarm-aware bars, power buttons and the actions menu are driven
 * by the card model and the server's real permissions. The card composes the same child views as
 * native (`dashboard.serverCard.identity`, `.address` and `.metrics`), so an extension can replace
 * one piece; `dashboard.serverRow.name.after` sits next to the name inside the identity view.
 * No artwork means a flat surface, never a placeholder image.
 */

const consoleDestination = (identifier: string) => ({ to: '/server/$id', params: { id: identifier } }) as const;
const filesDestination = (identifier: string) => ({ to: '/server/$id/files', params: { id: identifier } }) as const;
const settingsDestination = (identifier: string) =>
    ({ to: '/server/$id/settings', params: { id: identifier } }) as const;

const TONE_TEXT: Record<StatusTone, string> = {
    success: 'text-light-success dark:text-dark-success',
    warning: 'text-light-warning dark:text-dark-warning',
    danger: 'text-light-error dark:text-dark-error',
    neutral: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
};

const TONE_FILL: Record<'default' | 'warning' | 'danger', string> = {
    default: 'bg-light-primary dark:bg-dark-primary',
    warning: 'bg-light-warning dark:bg-dark-warning',
    danger: 'bg-light-error dark:bg-dark-error',
};

const TONE_VALUE: Record<'default' | 'warning' | 'danger', string> = {
    default: 'text-light-on-surface dark:text-dark-on-surface',
    warning: 'text-light-warning dark:text-dark-warning',
    danger: 'text-light-error dark:text-dark-error',
};

const POWER_BUTTON =
    'inline-flex items-center justify-center w-8 h-8 rounded-sm transition-colors duration-state-change ease-state-change';
const POWER_DISABLED = 'text-light-on-surface-variant/40 dark:text-dark-on-surface-variant/40 cursor-not-allowed';
const POWER_IDLE =
    'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high';
const POWER_PRIMARY =
    'text-light-primary dark:text-dark-primary hover:bg-light-primary/15 dark:hover:bg-dark-primary/15';
const MENU_BUTTON =
    'inline-flex items-center justify-center w-8 h-8 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change';

/** A whole number keeps no decimals ("200%", "6 GiB"); fractions keep one ("42.3%"). */
function formatPercent(value: number): string {
    const rounded = Math.round(value * 10) / 10;

    return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
}

/**
 * Bytes in the limit's unit when the reading is zero, so "0 GiB" lines up with "of 6 GiB limit"
 * (the Stitch card does this); every other value keeps the SDK's unit-aware formatting.
 */
function formatBytes(value: number, limit: number): string {
    if (value === 0 && limit > 0) {
        const unit = bytesToString(limit).split(' ')[1];
        if (unit !== undefined && unit !== 'Bytes') return `0 ${unit}`;
    }

    return bytesToString(value);
}

/** The power state as a plain word in its colour, like the server sidebar's. */
function StatusText({ state }: { readonly state: ServerCardState }) {
    const { t } = useT('dashboard');
    const status = cardStatus(state);

    return (
        <span role='status' className={cn('shrink-0 font-label text-label-md', TONE_TEXT[status.tone])}>
            {t(status.key)}
        </span>
    );
}

function MetricColumn({
    label,
    metric,
    kind,
    offline,
}: {
    readonly label: string;
    readonly metric: ServerStatMetric;
    readonly kind: 'cpu' | 'bytes';
    readonly offline: boolean;
}) {
    const { t } = useT('dashboard');
    const valueText = kind === 'cpu' ? formatPercent(metric.value) : formatBytes(metric.value, metric.limit);
    const limitText = kind === 'cpu' ? formatPercent(metric.limit) : bytesToString(metric.limit);
    const hasLimit = metric.limit > 0;
    const ratio = hasLimit ? Math.min(100, Math.max(0, (metric.value / metric.limit) * 100)) : null;
    const tone = metric.alarm ?? 'default';
    const valueTone =
        metric.alarm === null && offline
            ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            : TONE_VALUE[tone];

    return (
        <div className='flex flex-col gap-xs' data-plasma-alarm={metric.alarm ?? undefined}>
            <span className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider'>
                {label}
            </span>
            <span className={cn('font-mono text-headline-md tabular-nums', valueTone)} data-plasma-metric-value=''>
                {valueText}
            </span>
            <span
                data-plasma-metric-limit=''
                className='font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'
            >
                {hasLimit ? t('metric_limit', { limit: limitText }) : t('metric_unlimited')}
            </span>
            {ratio !== null && (
                <span
                    role='meter'
                    aria-label={t('metric_usage_label', { metric: label })}
                    aria-valuemin={0}
                    aria-valuemax={metric.limit}
                    aria-valuenow={Math.min(metric.value, metric.limit)}
                    aria-valuetext={t('metric_usage_value', { value: valueText, limit: limitText })}
                    className='mt-xs block h-1 w-full overflow-hidden rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high'
                >
                    <span
                        className={cn(
                            'block h-full rounded-full transition-[width] duration-state-change ease-state-change',
                            TONE_FILL[tone]
                        )}
                        style={{ width: `${ratio}%` }}
                    />
                </span>
            )}
        </div>
    );
}

function UsageSkeleton({ name }: { readonly name: string }) {
    const { t } = useT('dashboard');

    return (
        <div
            className='grid grid-cols-3 gap-lg'
            role='status'
            aria-busy='true'
            aria-label={t('usage_loading', { name })}
        >
            {[0, 1, 2].map((index) => (
                <div key={index} className='flex flex-col gap-xs' aria-hidden>
                    <Skeleton className='h-4 w-10 rounded-sm' />
                    <Skeleton className='h-6 w-16 rounded-sm' />
                    <Skeleton className='h-4 w-20 rounded-sm' />
                    <Skeleton className='mt-xs h-1 w-full rounded-full' />
                </div>
            ))}
        </div>
    );
}

function Usage({ model }: { readonly model: ServerCardModel }) {
    const { t } = useT('dashboard');
    const { state } = model;

    if (state.kind === 'loading') return <UsageSkeleton name={model.name} />;

    if (state.kind === 'unavailable') {
        return (
            <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {t('usage_unavailable')}
            </p>
        );
    }

    return (
        <div className='grid grid-cols-3 gap-lg'>
            <MetricColumn label={t('metric_cpu')} metric={state.cpu} kind='cpu' offline={state.power === 'offline'} />
            <MetricColumn
                label={t('metric_memory')}
                metric={state.memory}
                kind='bytes'
                offline={state.power === 'offline'}
            />
            <MetricColumn
                label={t('metric_disk')}
                metric={state.disk}
                kind='bytes'
                offline={state.power === 'offline'}
            />
        </div>
    );
}

function PowerButton({
    label,
    icon,
    disabled,
    primary,
    onClick,
}: {
    readonly label: string;
    readonly icon: SymbolName;
    readonly disabled: boolean;
    readonly primary: boolean;
    readonly onClick: () => void;
}) {
    return (
        <button
            type='button'
            aria-label={label}
            title={label}
            disabled={disabled}
            onClick={onClick}
            className={cn(POWER_BUTTON, disabled ? POWER_DISABLED : primary ? POWER_PRIMARY : POWER_IDLE)}
        >
            <Icon name={icon} className='text-title-md' />
        </button>
    );
}

/**
 * Only the actions the model grants are drawn. While a signal is in flight, or while the power
 * state is unknown/unavailable, every allowed action is disabled; Start is the one enabled action
 * of an offline server, Restart and Stop of any server that is not offline.
 */
function PowerControls({ model }: { readonly model: ServerCardModel }) {
    const { t } = useT('dashboard');
    const { state, permissions, actions, sending } = model;
    const ready = state.kind === 'ready' ? state : null;
    const offline = ready !== null && ready.power === 'offline';
    const notOffline = ready !== null && ready.power !== 'offline';
    const buttons: ReactNode[] = [];

    if (permissions.start) {
        const disabled = sending || !offline;
        buttons.push(
            <PowerButton
                key='start'
                label={t('power_start', { name: model.name })}
                icon='play_arrow'
                disabled={disabled}
                primary={!disabled}
                onClick={actions.start}
            />
        );
    }
    if (permissions.restart) {
        const disabled = sending || !notOffline;
        buttons.push(
            <PowerButton
                key='restart'
                label={t('power_restart', { name: model.name })}
                icon='refresh'
                disabled={disabled}
                primary={false}
                onClick={actions.restart}
            />
        );
    }
    if (permissions.stop) {
        const disabled = sending || !notOffline;
        buttons.push(
            <PowerButton
                key='stop'
                label={t('power_stop', { name: model.name })}
                icon='stop'
                disabled={disabled}
                primary={false}
                onClick={actions.stop}
            />
        );
    }

    if (buttons.length === 0) return null;

    return (
        <div
            className='flex items-center gap-xs'
            role='group'
            aria-label={t('power_group', { name: model.name })}
            aria-busy={sending ? true : undefined}
        >
            {buttons}
        </div>
    );
}

/** `server_card: detailed`: the server's sections as visible links, by the same permissions as its menu. */
function QuickLinks({ model, server }: Pick<ViewProps<'dashboard.serverCard'>, 'model' | 'server'>) {
    const { t } = useT('dashboard');
    const links = [
        ...(model.permissions.console
            ? [
                  {
                      label: t('action_console'),
                      icon: 'terminal',
                      destination: consoleDestination(model.identifier),
                  } as const,
              ]
            : []),
        ...(canUseFiles(server)
            ? [{ label: t('action_files'), icon: 'folder', destination: filesDestination(model.identifier) } as const]
            : []),
        ...(canUseSettings(server)
            ? [
                  {
                      label: t('action_settings'),
                      icon: 'tune',
                      destination: settingsDestination(model.identifier),
                  } as const,
              ]
            : []),
    ];
    if (links.length === 0) return null;

    return (
        <nav aria-label={t('actions_for', { name: model.name })} className='flex flex-wrap gap-sm'>
            {links.map(({ label, icon, destination }) => (
                <PanelLink
                    key={icon}
                    destination={destination}
                    className='inline-flex h-8 items-center gap-xs rounded-sm border border-light-outline bg-light-surface px-md font-label text-label-sm text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                >
                    <Icon name={icon} className='text-body-md' />
                    {label}
                </PanelLink>
            ))}
        </nav>
    );
}

function ServerMenu({
    model,
    server,
}: {
    readonly model: ServerCardModel;
    readonly server: ViewProps<'dashboard.serverCard'>['server'];
}) {
    const { t } = useT('dashboard');
    const { requestMove } = useDashboardRowActions();
    const items: ReactNode[] = [];

    if (model.permissions.console) {
        items.push(
            <DropdownMenu.Item key='console' icon={Terminal} destination={consoleDestination(model.identifier)}>
                {t('action_console')}
            </DropdownMenu.Item>
        );
    }
    if (canUseFiles(server)) {
        items.push(
            <DropdownMenu.Item key='files' icon={FolderOpen} destination={filesDestination(model.identifier)}>
                {t('action_files')}
            </DropdownMenu.Item>
        );
    }
    if (canUseSettings(server)) {
        items.push(
            <DropdownMenu.Item key='settings' icon={Settings} destination={settingsDestination(model.identifier)}>
                {t('action_settings')}
            </DropdownMenu.Item>
        );
    }
    if (requestMove !== undefined) {
        items.push(
            <DropdownMenu.Item key='move' icon={FolderInput} onClick={() => requestMove(server)}>
                {t('action_move')}
            </DropdownMenu.Item>
        );
    }

    if (items.length === 0) return null;

    return (
        <DropdownMenu
            triggerClassName={MENU_BUTTON}
            triggerContent={
                <>
                    <Icon name='more_vert' className='text-title-md' />
                    <span className='sr-only'>{t('actions_for', { name: model.name })}</span>
                </>
            }
        >
            {items}
        </DropdownMenu>
    );
}

/**
 * `dashboard.serverCard.identity`: the Stitch card's title link, optional description and the
 * `dashboard.serverRow.name.after` slot next to the name, as native's identity view does.
 */
export function ServerCardIdentity({ model, server, className }: ViewProps<'dashboard.serverCard.identity'>) {
    return (
        <div className={cn('flex min-w-0 flex-col gap-xs', className)} data-plasma-server-card-identity=''>
            <div className='flex min-w-0 flex-wrap items-center gap-sm'>
                <h3 className='min-w-0 truncate font-title text-title-md text-light-on-surface dark:text-dark-on-surface'>
                    {model.permissions.console ? (
                        <PanelLink
                            destination={consoleDestination(model.identifier)}
                            className='plasma-server-card-title-link'
                        >
                            {model.name}
                        </PanelLink>
                    ) : (
                        model.name
                    )}
                </h3>
                <PlayerCount address={model.address ?? ''} tags={server.attributes.egg_tags} variant='card' />
                <Slot name='dashboard.serverRow.name.after' data={server} />
            </div>
            {model.description !== null && model.description !== '' && (
                <p
                    className='line-clamp-2 break-words font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    data-plasma-server-description=''
                >
                    {model.description}
                </p>
            )}
        </div>
    );
}

/** `dashboard.serverCard.address`: the Stitch address line (or its loading placeholder). */
export function ServerCardAddress({ model, className }: ViewProps<'dashboard.serverCard.address'>) {
    const { t } = useT('dashboard');
    const { state } = model;

    return (
        <div className={cn('min-w-0', className)} data-plasma-server-card-address=''>
            {state.kind === 'loading' && model.address === null ? (
                <Skeleton className='mt-1 h-4 w-32 rounded-sm' />
            ) : (
                <p className='truncate font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant plasma-ip'>
                    {model.address ?? t('no_address')}
                </p>
            )}
        </div>
    );
}

/** `dashboard.serverCard.metrics`: the three Stitch metric columns (or their loading/unavailable state). */
export function ServerCardMetrics({ model, className }: ViewProps<'dashboard.serverCard.metrics'>) {
    return (
        <div className={className} data-plasma-server-card-metrics=''>
            <Usage model={model} />
        </div>
    );
}

export default function ServerCard({ model, server, className }: ViewProps<'dashboard.serverCard'>) {
    const { t } = useT('dashboard');
    const detailed = usePlasmaSettings().server_card === 'detailed';
    const eggUuid = eggUuidOf(server);
    const images = useEggImages(eggUuid !== null);
    const [brokenArt, setBrokenArt] = useState<string | null>(null);
    const candidate = safeImageUrl(eggUuid === null ? null : images.data?.[eggUuid]);
    const artUrl = candidate !== null && candidate !== brokenArt ? candidate : null;
    const { state } = model;
    const stateName = state.kind === 'ready' ? state.power : state.kind;

    return (
        <article
            aria-label={model.name}
            data-plasma-server-card='card'
            data-plasma-state={stateName}
            className={cn(
                'plasma-server-card relative overflow-hidden h-full rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline hover:border-light-primary/60 dark:hover:border-dark-primary/60 flex flex-col justify-between transition-colors duration-state-change ease-state-change',
                className
            )}
        >
            {artUrl !== null && (
                <div
                    className='plasma-server-card-art absolute inset-x-0 top-0 h-36 pointer-events-none select-none overflow-hidden'
                    aria-hidden='true'
                >
                    <img
                        src={artUrl}
                        alt=''
                        loading='lazy'
                        className='w-full h-full object-cover opacity-30'
                        onError={() => setBrokenArt(artUrl)}
                    />
                    <div className='absolute inset-0 bg-gradient-to-b from-light-surface-container/25 via-light-surface-container/85 to-light-surface-container dark:from-dark-surface-container/25 dark:via-dark-surface-container/85 dark:to-dark-surface-container' />
                </div>
            )}

            <div className='plasma-server-card-main relative z-10 p-xl pb-lg flex flex-col gap-lg'>
                <header className='flex items-start justify-between gap-md'>
                    <div className='flex min-w-0 flex-col gap-xs'>
                        <View name='dashboard.serverCard.identity' model={model} server={server} />
                        <View name='dashboard.serverCard.address' model={model} server={server} />
                    </div>
                    <StatusText state={state} />
                </header>

                <View name='dashboard.serverCard.metrics' model={model} server={server} />
                {detailed && <QuickLinks model={model} server={server} />}
            </div>

            <footer className='plasma-server-card-footer relative z-10 px-xl py-sm border-t border-light-outline dark:border-dark-outline bg-light-surface/35 dark:bg-dark-surface/35 flex items-center justify-between gap-md'>
                <PowerControls model={model} />
                <div className='flex items-center gap-xs'>
                    {model.permissions.console && (
                        <PanelLink
                            destination={consoleDestination(model.identifier)}
                            className='inline-flex items-center gap-xs font-label text-label-sm text-light-primary dark:text-dark-primary-text hover:underline transition-colors duration-state-change ease-state-change'
                        >
                            {t('open_console')}
                            <Icon name='arrow_forward' className='text-label-lg' />
                        </PanelLink>
                    )}
                    <ServerMenu model={model} server={server} />
                </div>
            </footer>
        </article>
    );
}
