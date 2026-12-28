import type { ServerConsoleModel, ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { usePlasmaSettings } from '../core/themeSettings';
import { Icon } from '../icons';
import { ServerPresentationProvider } from '../overview/serverPresentation';
import { ServerNotices } from '../overview/ServerNotices';
import { ServerPageHeader } from '../overview/ServerPageHeader';
import { useDocumentTitle } from '../overview/useDocumentTitle';
import { useServerLiveStatus } from '../overview/useServerLiveStatus';
import { visibleGraphs } from '../overview/liveGraphs';
import { ServerPageFooter } from '../databases/pageChrome';
import { NoticeDismissButton } from '../ui/noticeLayer';
import { dismissNotice, isNoticeDismissed, useNoticeVersion } from '../ui/noticeDismiss';
import { cn } from '../ui/cn';
import { Slot, View } from '../core/panelHost';

const NOTICE_KEYS: Record<NonNullable<ServerConsoleModel['notice']>, string> = {
    maintenance: 'notice_maintenance',
    installing: 'notice_installing',
    transferring: 'notice_transferring',
};

/**
 * `page.server.console`: the Stitch console page. The shell owns the server sidebar; this page
 * draws the console's own header (breadcrumb, server state, uptime, power controls), the shared
 * stats tiles, the terminal view, the Live usage graph card, and keeps the before/after slots and
 * feature views. The terminal keeps running in the engine while `active` is false; only the
 * document title follows the visible page.
 *
 * At desktop the page is a flex column that takes the height <main> gives it (see the
 * `:has(> [data-plasma-console-page])` wrapper rule in console.css): the grid shrinks with the
 * viewport, the connection banner, notices and feature views, and the footer closes the page.
 * The grid's 260px floor keeps the terminal and Live usage usable; below that the page keeps its
 * natural min-height and <main> scrolls instead of squeezing the cards into each other.
 */
export default function ConsolePage({ model, active, className }: ViewProps<'page.server.console'>) {
    const { t } = useT('console');
    const { live_usage_position: position, live_usage_graphs: graphs } = usePlasmaSettings();
    // With every graph off there is no card, so the terminal takes the whole row.
    const usagePosition = visibleGraphs(graphs).length === 0 ? 'terminal' : position;
    const server = model.server;
    const live = useServerLiveStatus(server);
    useDocumentTitle(active ? `${server.attributes.name} | ${t('title')}` : null);
    useNoticeVersion();
    const noticeKey = model.notice === null ? null : `plasma:console-notice:${server.attributes.uuid}:${model.notice}`;
    const noticeHidden = noticeKey !== null && isNoticeDismissed(noticeKey);

    return (
        <ServerPresentationProvider value='console'>
            <div className={cn('flex min-w-0 flex-1 flex-col lg:pb-lg', className)} data-plasma-console-page=''>
                <ServerPageHeader server={server} live={live} description={model.description} presentation='console' />

                <div className='flex w-full flex-1 flex-col gap-lg pt-lg'>
                    <Slot name='server.console.before' data={server} />
                    <View name='server.stats' />
                    {model.notice !== null && !noticeHidden && (
                        <div
                            role='alert'
                            data-plasma-notice='console'
                            className='flex w-full items-center gap-sm rounded-sm border border-light-warning/40 bg-light-warning/10 px-md py-sm text-body-sm text-light-warning dark:border-dark-warning/40 dark:bg-dark-warning/10 dark:text-dark-warning'
                        >
                            <Icon name='warning' className='shrink-0 text-title-md' />
                            <span className='min-w-0 flex-1'>{t(NOTICE_KEYS[model.notice])}</span>
                            <NoticeDismissButton
                                onDismiss={() => {
                                    if (noticeKey !== null) dismissNotice(noticeKey, 'session');
                                }}
                                label={t('notice_dismiss')}
                            />
                        </div>
                    )}
                    <ServerNotices server={{ uuid: server.attributes.uuid, server }} />
                    {usagePosition === 'terminal' ? (
                        <div className='flex min-h-0 flex-1 flex-col lg:min-h-[260px]'>
                            <View name='server.terminal' className='flex-1' />
                        </div>
                    ) : (
                        <div
                            className={cn(
                                'grid flex-1 grid-cols-1 items-stretch gap-lg lg:min-h-[260px]',
                                usagePosition === 'right' && 'lg:grid-cols-12'
                            )}
                            data-plasma-usage={usagePosition}
                        >
                            {usagePosition === 'above' && (
                                <div className='flex min-h-0 min-w-0 flex-col'>
                                    <View name='server.graphs' className='flex-1' />
                                </div>
                            )}
                            <div
                                className={cn(
                                    'flex min-h-0 min-w-0 flex-col',
                                    usagePosition === 'right' && 'lg:col-span-8'
                                )}
                            >
                                <View name='server.terminal' className='flex-1' />
                            </div>
                            {usagePosition !== 'above' && (
                                <div
                                    className={cn(
                                        'flex min-h-0 min-w-0 flex-col',
                                        usagePosition === 'right' && 'lg:col-span-4'
                                    )}
                                >
                                    <View name='server.graphs' className='flex-1' />
                                </div>
                            )}
                        </div>
                    )}
                    <Slot name='server.console.after' data={server} />
                    {model.features.map((name) => (
                        <View key={name} name={name} />
                    ))}
                    <ServerPageFooter />
                </div>
            </div>
        </ServerPresentationProvider>
    );
}
