import { useEffect, useState } from 'react';
import { readServerPages, useProviderConfig } from '../core/config';
import { isRecord } from '../core/records';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { usePanelHost } from '../core/panelHost';

/*
 * Minecraft Java player counts in the placements the provider setting offers (sidebar, stat
 * block, server card) plus the dashboard information tile, which shares the stat-block
 * placement. The public mcsrvstat API is polled every five seconds only while a matching
 * placement is mounted and the egg is Minecraft Java.
 */

export type PlayerCountVariant = 'sidebar' | 'stat' | 'card' | 'info';

export interface PlayerCountProps {
    readonly address: string;
    readonly tags: readonly string[];
    readonly variant: PlayerCountVariant;
}

interface PlayerStatus {
    readonly online: boolean;
    readonly onlinePlayers: number;
    readonly maxPlayers: number;
}

const OFFLINE: PlayerStatus = { online: false, onlinePlayers: 0, maxPlayers: 0 };
/** What the Theme Editor's sample server answers. */
const PREVIEW: PlayerStatus = { online: true, onlinePlayers: 14, maxPlayers: 60 };
const POLL_INTERVAL_MS = 5000;

/** Bedrock eggs and non-Minecraft eggs do not answer the Java status protocol. */
export function isMinecraftJava(tags: readonly string[]): boolean {
    return tags.includes('minecraft') && !tags.includes('bedrock');
}

async function fetchPlayerStatus(address: string, signal: AbortSignal): Promise<PlayerStatus> {
    try {
        const response = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(address)}`, {
            signal,
            headers: { Accept: 'application/json' },
        });
        if (!response.ok) return OFFLINE;
        const payload: unknown = await response.json();
        if (!isRecord(payload)) return OFFLINE;
        const players = isRecord(payload.players) ? payload.players : {};

        return {
            online: payload.online === true,
            onlinePlayers: typeof players.online === 'number' ? players.online : 0,
            maxPlayers: typeof players.max === 'number' ? players.max : 0,
        };
    } catch {
        // An unreachable status API reads as offline; the page keeps working.
        return OFFLINE;
    }
}

/** The placement settings value that matches a variant. */
const PLACEMENT: Record<PlayerCountVariant, 'sidebar' | 'stat_block' | 'server_card'> = {
    sidebar: 'sidebar',
    stat: 'stat_block',
    card: 'server_card',
    info: 'stat_block',
};

/** Whether the player count is configured and applicable for this variant, address and egg. */
export function usePlayerCountVisible(address: string, tags: readonly string[], variant: PlayerCountVariant): boolean {
    const config = useProviderConfig();
    const { enabled, placement } = readServerPages(config).playerCount;

    return enabled && address !== '' && isMinecraftJava(tags) && placement === PLACEMENT[variant];
}

function playerValue(
    status: PlayerStatus | null,
    t: (key: string, values?: Record<string, string | number>) => string
): string {
    if (status === null) return '…';
    if (!status.online) return t('players_offline');
    if (status.maxPlayers > 0) return t('players_value', { online: status.onlinePlayers, max: status.maxPlayers });

    return String(status.onlinePlayers);
}

function sidebarText(
    status: PlayerStatus | null,
    t: (key: string, values?: Record<string, string | number>) => string
): string {
    if (status === null) return t('players_sidebar_checking');
    if (!status.online) return t('players_sidebar_offline');
    if (status.maxPlayers > 0) {
        return t('players_sidebar_value', { online: status.onlinePlayers, max: status.maxPlayers });
    }

    return t('players_sidebar_only', { online: status.onlinePlayers });
}

export function PlayerCount({ address, tags, variant }: PlayerCountProps) {
    const { t } = useT('console');
    const visible = usePlayerCountVisible(address, tags, variant);
    const previewed = usePanelHost() !== null;
    const [status, setStatus] = useState<PlayerStatus | null>(previewed ? PREVIEW : null);

    useEffect(() => {
        if (!visible || previewed) return undefined;
        let controller = new AbortController();
        setStatus(null);

        const tick = () => {
            controller.abort();
            controller = new AbortController();
            const { signal } = controller;
            void fetchPlayerStatus(address, signal).then((next) => {
                // A request replaced by the next poll was cancelled, which says nothing about the server.
                if (!signal.aborted) setStatus(next);
            });
        };

        tick();
        const timer = window.setInterval(tick, POLL_INTERVAL_MS);

        return () => {
            window.clearInterval(timer);
            controller.abort();
        };
    }, [address, previewed, visible]);

    if (!visible) return null;

    const value = playerValue(status, t);
    const title = t('players_title', { value: status === null ? t('players_checking') : value });

    if (variant === 'stat') {
        return (
            <article
                className='plasma-stat flex flex-col justify-between gap-xs rounded-lg border border-light-outline bg-light-surface-container p-md dark:border-dark-outline dark:bg-dark-surface-container lg:col-span-2'
                data-plasma-stat='players'
                data-plasma-players=''
            >
                <span className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('players_label')}
                </span>
                <div className='flex flex-col gap-xs'>
                    <span className='font-mono text-headline-md tabular-nums text-light-on-surface dark:text-dark-on-surface'>
                        {value}
                    </span>
                    <span className='min-h-[16px] font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {status !== null && status.online && status.maxPlayers > 0 ? t('players_stat_hint') : ' '}
                    </span>
                </div>
            </article>
        );
    }

    if (variant === 'info') {
        const online = status !== null && status.online;

        return (
            <span
                className={
                    online
                        ? 'break-words font-mono text-mono-sm tabular-nums text-light-success dark:text-dark-success'
                        : 'break-words font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }
                title={title}
                aria-label={title}
            >
                {status !== null && status.online && status.maxPlayers > 0
                    ? `${value} ${t('players_connected')}`
                    : value}
            </span>
        );
    }

    if (variant === 'card') {
        return (
            <span
                className='plasma-player-count inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                title={title}
                aria-label={title}
            >
                <Icon name='group' className='text-body-sm' />
                {value}
            </span>
        );
    }

    return (
        <div
            className='plasma-player-sidebar flex items-center gap-xs px-sm py-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
            title={title}
        >
            <Icon name='group' className='text-body-sm' />
            <span>{sidebarText(status, t)}</span>
        </div>
    );
}
