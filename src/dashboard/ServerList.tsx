import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from '@pterodactyl/sdk';
import type { ServerListItem, ViewProps } from '@pterodactyl/sdk/theme';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import { describeApiError } from '../core/api/request';
import { useT } from '../i18n';
import { usePlasmaSettings } from '../core/themeSettings';
import { Icon, type SymbolName } from '../icons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DashboardNotice } from './DashboardNotice';
import { QuickActions } from './QuickActions';
import { ServerCardSkeleton } from './ServerCardSkeleton';
import { ServerGroup } from './ServerGroup';
import { DashboardRowContext } from './dashboardContext';
import {
    addServerToFolder,
    deleteFolder,
    removeServerFromFolder,
    useEggImages,
    useFolders,
    usePageEggServers,
} from './dashboardApi';
import { groupServers, type ServerGroup as ServerGroupModel } from './dashboardGroups';
import {
    orderBucket,
    readDashboardView,
    readOrderMap,
    writeDashboardView,
    writeOrderMap,
    type DashboardView,
    type OrderMap,
} from './dashboardOrder';
import { applyOrder, flattenFolders, folderOfServer, reorder, serverMatches, type ServerFolder } from './folderTree';
import { FolderDialog } from './FolderDialog';
import {
    isFolderOpen as isFolderOpenIn,
    pruneOpenFolders,
    setAllFoldersOpen,
    type FolderOpenState,
} from './folderOpenState';
import { MoveServerDialog } from './MoveServerDialog';
import { cn } from '../ui/cn';
import { PanelLink, Slot, useCurrentUser, usePanelHost } from '../core/panelHost';

type DragPayload = { readonly serverId: number; readonly uuid: string; readonly groupKey: string };

interface FolderDialogState {
    readonly mode: 'create' | 'edit';
    readonly folder: ServerFolder | null;
    readonly parentId: number | null;
}

const SEARCH_INPUT =
    'w-full h-9 pl-2xl pr-10 rounded-sm bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-body-sm focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary';
const SEGMENT_GROUP =
    'inline-flex items-center p-xs rounded-sm bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline';
const SEGMENT_ON =
    'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface';
const SEGMENT_OFF =
    'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface';
const VIEW_BUTTON =
    'inline-flex items-center justify-center w-8 h-8 rounded-sm transition-colors duration-state-change ease-state-change';
const OUTLINE_BUTTON =
    'inline-flex items-center gap-xs h-9 px-md rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high font-label text-label-sm transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface';
const COLLAPSE_ALL_BUTTON =
    'inline-flex items-center gap-xs h-9 px-md rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high font-label text-label-sm transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface';
const PRIMARY_LINK =
    'inline-flex items-center justify-center gap-xs h-10 px-lg rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary/90 dark:hover:bg-dark-primary/90 transition-colors duration-state-change ease-state-change';
const PAGER_BUTTON =
    'inline-flex items-center justify-center w-8 h-8 rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-state-change ease-state-change';

/** The node that directly owns a server, searching nested subfolders. */
function findGroupOfServer(groups: readonly ServerGroupModel[], uuid: string): ServerGroupModel | undefined {
    for (const group of groups) {
        if (group.servers.some((item) => item.uuid === uuid)) return group;
        const nested = findGroupOfServer(group.children, uuid);
        if (nested !== undefined) return nested;
    }

    return undefined;
}

function DashboardEmpty({
    icon,
    title,
    description,
    action,
}: {
    readonly icon: SymbolName;
    readonly title: string;
    readonly description: string;
    readonly action?: ReactNode;
}) {
    return (
        <div className='rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline px-lg py-2xl flex flex-col items-center text-center gap-lg'>
            <span className='w-12 h-12 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline flex items-center justify-center text-light-primary dark:text-dark-primary'>
                <Icon name={icon} className='text-headline-md' />
            </span>
            <div className='flex w-full max-w-[28rem] flex-col gap-xs'>
                <p className='font-title text-title-md text-light-on-surface dark:text-dark-on-surface'>{title}</p>
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {description}
                </p>
            </div>
            {action}
        </div>
    );
}

/**
 * `dashboard.serverList`: the Stitch minimal user dashboard. The engine model owns the page, its
 * pagination; the Plasma folders only group the cards of the loaded page, and the egg-included
 * read only adds artwork to them. Both are supplementary: their failure leaves the server cards
 * usable and explains itself above them.
 */
export default function ServerList({ model, className }: ViewProps<'dashboard.serverList'>) {
    const { home_background_image: homeBg, home_overlay_darkness: homeOverlay } = usePlasmaSettings();
    const { t } = useT('dashboard');
    const user = useCurrentUser();
    const host = usePanelHost();
    const [query, setQuery] = useState('');
    const [view, setView] = useState<DashboardView>(() => (host === null ? readDashboardView() : 'grid'));
    const [serverOrder, setServerOrder] = useState<OrderMap>(() => readOrderMap(user.uuid, 'servers'));
    const folderOrder = useMemo(() => readOrderMap(user.uuid, 'folders'), [user.uuid]);
    const [drag, setDrag] = useState<DragPayload | null>(null);
    const [dropTarget, setDropTarget] = useState<string | null>(null);
    const [openFolders, setOpenFolders] = useState<FolderOpenState>({});
    const preSearchOpen = useRef<FolderOpenState | null>(null);
    const [folderDialog, setFolderDialog] = useState<FolderDialogState | null>(null);
    const [deleting, setDeleting] = useState<ServerFolder | null>(null);
    const [deleteError, setDeleteError] = useState('');
    const [deletePending, setDeletePending] = useState(false);
    const [moving, setMoving] = useState<Server | null>(null);

    const foldersQuery = useFolders();
    const folders = useMemo(() => foldersQuery.data?.data ?? [], [foldersQuery.data]);
    const allFolders = useMemo(() => flattenFolders(folders).map(({ folder }) => folder), [folders]);
    // Folder toggles survive refetches; folders that vanished from the tree are forgotten.
    useEffect(() => {
        setOpenFolders((previous) => pruneOpenFolders(previous, folders));
    }, [folders]);
    const eggImages = useEggImages();
    const images = eggImages.data;
    const hasImages = images !== undefined && Object.keys(images).length > 0;
    const { pagination } = model;
    const page = pagination?.currentPage ?? 1;
    const eggServers = usePageEggServers(page, !model.loading && model.servers.length > 0 && hasImages);

    // Only the server object is enriched (with the egg relationship); the card model stays the list's.
    const enriched = useMemo(() => {
        const byUuid = eggServers.data;
        if (byUuid === undefined || byUuid.size === 0) return model.servers;

        return model.servers.map((item) => {
            const included = byUuid.get(item.server.attributes.uuid);

            return included === undefined ? item : { ...item, server: included };
        });
    }, [model.servers, eggServers.data]);

    const grouped = useMemo(() => groupServers(enriched, folders, folderOrder), [enriched, folders, folderOrder]);
    const ordered = useMemo(() => {
        const orderGroup = (group: ServerGroupModel): ServerGroupModel => ({
            ...group,
            servers: applyOrder(
                group.servers,
                serverOrder[orderBucket(group.folder?.id ?? null)],
                (item) => item.server.attributes.internal_id
            ),
            children: group.children.map(orderGroup),
        });

        return grouped.map(orderGroup);
    }, [grouped, serverOrder]);

    const needle = query.trim();
    const searching = needle !== '';
    const visibleGroups = useMemo(() => {
        if (!searching) return ordered;

        const filterGroup = (group: ServerGroupModel): ServerGroupModel | null => {
            const servers = group.servers.filter((item) => serverMatches(item.server, needle));
            const children = group.children.flatMap((child) => {
                const kept = filterGroup(child);
                return kept === null ? [] : [kept];
            });

            return servers.length === 0 && children.length === 0 ? null : { ...group, servers, children };
        };

        return ordered.flatMap((group) => {
            const kept = filterGroup(group);
            return kept === null ? [] : [kept];
        });
    }, [ordered, searching, needle]);
    // Every server on the page belongs to exactly one group, so the filtered totals ignore nesting.
    const visibleServers = useMemo(
        () => (searching ? enriched.filter((item) => serverMatches(item.server, needle)) : enriched),
        [enriched, searching, needle]
    );

    // While filtering, open every folder so matches inside collapsed folders stay visible; the
    // toggles from before the search come back when the filter is cleared.
    useEffect(() => {
        if (!searching) return;
        setOpenFolders((previous) =>
            allFolders.every((folder) => previous[folder.id] === true) ? previous : setAllFoldersOpen(folders, true)
        );
    }, [searching, folders, allFolders]);

    const changeQuery = (next: string): void => {
        const nextSearching = next.trim() !== '';
        if (nextSearching && !searching) {
            preSearchOpen.current = openFolders;
        } else if (!nextSearching && searching) {
            const restore = preSearchOpen.current;
            preSearchOpen.current = null;
            if (restore !== null) setOpenFolders(pruneOpenFolders(restore, folders));
        }
        setQuery(next);
    };

    const multiPage = (pagination?.totalPages ?? 1) > 1;
    const runningVisible = visibleServers.filter(
        (item) => item.state.kind === 'ready' && item.state.power === 'running'
    ).length;
    const pageTotal = model.servers.length;

    const serverCount = (count: number): string =>
        count === 1 ? t('server_one', { count }) : t('server_many', { count });

    const summary = model.loading
        ? t('loading_servers')
        : searching
          ? `${multiPage ? t('filtered_page', { shown: visibleServers.length, total: pageTotal }) : pageTotal === 1 ? t('filtered_one', { shown: visibleServers.length, total: pageTotal }) : t('filtered_many', { shown: visibleServers.length, total: pageTotal })} · ${t('running', { count: runningVisible })}`
          : `${serverCount(model.totals.servers)} · ${t(multiPage ? 'running_on_page' : 'running', { count: model.totals.runningOnPage })}`;

    const serversEmpty = !model.loading && model.servers.length === 0;
    const noMatches = !model.loading && searching && model.servers.length > 0 && visibleServers.length === 0;
    const showEmpty = serversEmpty || noMatches;
    const canDrag = !searching;

    const foldersFailed = foldersQuery.isError;
    const artworkFailed = model.servers.length > 0 && (eggImages.isError || eggServers.isError);

    const changeView = (next: DashboardView) => {
        setView(next);
        writeDashboardView(next);
    };

    const folderOpen = (folder: ServerFolder): boolean => isFolderOpenIn(openFolders, folder);
    const toggleFolder = (folder: ServerFolder): void => {
        setOpenFolders((previous) => ({ ...previous, [folder.id]: !isFolderOpenIn(previous, folder) }));
    };
    const anyFolderExpanded = allFolders.some((folder) => isFolderOpenIn(openFolders, folder));
    const toggleAllFolders = (): void => {
        setOpenFolders(setAllFoldersOpen(folders, !anyFolderExpanded));
    };
    const showFolderControls = folders.length > 0 && !model.loading && !showEmpty;

    const goToPage = (next: number) => {
        changeQuery('');
        setDrag(null);
        setDropTarget(null);
        model.actions.setPage(next);
    };

    const refreshFolders = async (): Promise<void> => {
        await foldersQuery.refetch();
    };

    const applyMove = async (serverId: number, serverUuid: string, destination: number | null): Promise<void> => {
        const holder = folderOfServer(folders, serverUuid);
        if (destination === null) {
            if (holder !== null) await removeServerFromFolder(holder.id, serverId);
        } else if (holder?.id !== destination) {
            await addServerToFolder(destination, serverId);
        }
        await refreshFolders();
    };

    const reportMoveError = (cause: unknown): void => {
        toast.error(describeApiError(cause));
    };

    const requestMove = (server: Server): void => setMoving(server);

    const confirmMove = async (destination: number | null): Promise<void> => {
        if (moving === null) return;
        await applyMove(moving.attributes.internal_id, moving.attributes.uuid, destination);
        const folderName =
            destination === null
                ? null
                : (flattenFolders(folders).find((choice) => choice.folder.id === destination)?.folder.name ?? null);
        toast.success(
            folderName === null
                ? t('move_success_ungrouped', { name: moving.attributes.name })
                : t('move_success_folder', { name: moving.attributes.name, folder: folderName })
        );
        setMoving(null);
    };

    const confirmDelete = async (): Promise<void> => {
        if (deleting === null) return;
        setDeletePending(true);
        setDeleteError('');
        try {
            await deleteFolder(deleting.id);
            await refreshFolders();
            toast.success(t('folder_deleted_toast', { name: deleting.name }));
            setDeleting(null);
        } catch (cause) {
            setDeleteError(describeApiError(cause));
        } finally {
            setDeletePending(false);
        }
    };

    const onFolderSaved = (message: string): void => {
        setFolderDialog(null);
        toast.success(message);
        void refreshFolders();
    };

    const openCreateFolder = (parentId: number | null): void => {
        // A new subfolder shows up inside its parent, so that parent must be open to reveal it.
        if (parentId !== null) setOpenFolders((previous) => ({ ...previous, [parentId]: true }));
        setFolderDialog({ mode: 'create', folder: null, parentId });
    };
    const openRenameFolder = (folder: ServerFolder): void =>
        setFolderDialog({ mode: 'edit', folder, parentId: folder.parent_id });
    const openDeleteFolder = (folder: ServerFolder): void => {
        setDeleteError('');
        setDeleting(folder);
    };

    const groupOf = (uuid: string): ServerGroupModel | undefined => findGroupOfServer(ordered, uuid);

    const onStartServerDrag = (event: DragEvent<HTMLLIElement>, item: ServerListItem): void => {
        if (!canDrag) return;
        const group = groupOf(item.uuid);
        if (group === undefined) return;
        event.dataTransfer.setData('text/plain', `server:${item.uuid}`);
        event.dataTransfer.effectAllowed = 'move';
        setDrag({ serverId: item.server.attributes.internal_id, uuid: item.uuid, groupKey: group.key });
    };

    const onEndDrag = (): void => {
        setDrag(null);
        setDropTarget(null);
    };

    const onDragOverServer = (event: DragEvent<HTMLLIElement>, item: ServerListItem): void => {
        if (drag === null || !canDrag) return;
        event.preventDefault();
        event.stopPropagation();
        setDropTarget(`row:${item.uuid}`);
    };

    const reorderGroup = (group: ServerGroupModel, sourceUuid: string, targetUuid: string): void => {
        const from = group.servers.findIndex((item) => item.uuid === sourceUuid);
        const to = group.servers.findIndex((item) => item.uuid === targetUuid);
        if (from < 0 || to < 0 || from === to) return;
        const ids = reorder(group.servers, from, to).map((item) => item.server.attributes.internal_id);
        const key = orderBucket(group.folder?.id ?? null);
        const next: OrderMap = { ...serverOrder, [key]: ids };
        writeOrderMap(user.uuid, 'servers', next);
        setServerOrder(next);
    };

    const onDropOnServer = (event: DragEvent<HTMLLIElement>, item: ServerListItem): void => {
        event.preventDefault();
        event.stopPropagation();
        const payload = drag;
        setDrag(null);
        setDropTarget(null);
        if (payload === null || !canDrag || payload.uuid === item.uuid) return;
        const targetGroup = groupOf(item.uuid);
        if (targetGroup === undefined) return;
        if (targetGroup.key === payload.groupKey) {
            reorderGroup(targetGroup, payload.uuid, item.uuid);
            return;
        }
        void applyMove(payload.serverId, payload.uuid, targetGroup.folder?.id ?? null).catch(reportMoveError);
    };

    const onDragOverGroup = (event: DragEvent<HTMLElement>, group: ServerGroupModel): void => {
        if (drag === null || !canDrag) return;
        event.preventDefault();
        setDropTarget(`group:${group.key}`);
    };

    const onDropOnGroup = (event: DragEvent<HTMLElement>, group: ServerGroupModel): void => {
        if (!canDrag) return;
        event.preventDefault();
        const payload = drag;
        setDrag(null);
        setDropTarget(null);
        if (payload === null || payload.groupKey === group.key) return;
        void applyMove(payload.serverId, payload.uuid, group.folder?.id ?? null).catch(reportMoveError);
    };

    const clearSearchButton = (
        <button type='button' onClick={() => changeQuery('')} className={OUTLINE_BUTTON}>
            <Icon name='close' className='text-title-md' />
            {t('clear_search')}
        </button>
    );
    const newServerLink = (
        <PanelLink destination={{ to: '/panel/servers/new' }} className={PRIMARY_LINK}>
            <Icon name='add' className='text-title-md' />
            {t('new_server')}
        </PanelLink>
    );
    // The move dialog lists folders; while they are unknown (loading or failed) it would claim there
    // are none, so the entry waits until the folder tree is available.
    const rowActions = foldersQuery.data !== undefined ? { requestMove } : {};
    const movingFolderId = moving === null ? null : (folderOfServer(folders, moving.attributes.uuid)?.id ?? null);

    return (
        <div
            className={cn('plasma-dashboard flex flex-col gap-xl', className)}
            data-plasma-view={view}
            data-plasma-home-bg={homeBg !== null ? '' : undefined}
            style={
                homeBg !== null
                    ? {
                          backgroundImage: `linear-gradient(rgba(0,0,0,${(homeOverlay / 100).toFixed(2)}),rgba(0,0,0,${(homeOverlay / 100).toFixed(2)})), url("${homeBg}")`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                          borderRadius: '16px',
                      }
                    : undefined
            }
        >
            <QuickActions canCreateServers={model.canCreateServers} />

            <section aria-label={t('header_region')} className='flex flex-wrap items-center justify-between gap-md'>
                <div className='flex flex-col gap-xs'>
                    <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                        {t('title')}
                    </h1>
                    <p
                        className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        aria-live='polite'
                    >
                        {summary}
                    </p>
                </div>

                <div className='flex flex-wrap items-center gap-sm md:gap-md'>
                    <label className='relative flex items-center w-full sm:w-56 lg:w-64'>
                        <Icon
                            name='search'
                            className='text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-md pointer-events-none'
                        />
                        <input
                            type='search'
                            value={query}
                            placeholder={t('search_placeholder')}
                            aria-label={t('search_label')}
                            className={SEARCH_INPUT}
                            onChange={(event) => changeQuery(event.currentTarget.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Escape') changeQuery('');
                            }}
                        />
                        {query !== '' && (
                            <button
                                type='button'
                                aria-label={t('clear_search')}
                                title={t('clear_search')}
                                onClick={() => changeQuery('')}
                                className='absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-7 h-7 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change'
                            >
                                <Icon name='close' className='text-label-lg' />
                            </button>
                        )}
                    </label>

                    {showFolderControls && (
                        <button type='button' className={COLLAPSE_ALL_BUTTON} onClick={toggleAllFolders}>
                            <Icon
                                name={anyFolderExpanded ? 'unfold_less' : 'unfold_more'}
                                className='text-title-md shrink-0'
                            />
                            {anyFolderExpanded ? t('collapse_all') : t('expand_all')}
                        </button>
                    )}

                    <button type='button' className={OUTLINE_BUTTON} onClick={() => openCreateFolder(null)}>
                        <Icon
                            name='create_new_folder'
                            className='text-title-md shrink-0 text-light-primary dark:text-dark-primary'
                        />
                        {t('new_folder')}
                    </button>

                    <div className={SEGMENT_GROUP} role='group' aria-label={t('view_group')}>
                        <button
                            type='button'
                            className={cn(VIEW_BUTTON, view === 'grid' ? SEGMENT_ON : SEGMENT_OFF)}
                            aria-label={t('view_grid')}
                            title={t('view_grid')}
                            aria-pressed={view === 'grid'}
                            onClick={() => changeView('grid')}
                        >
                            <Icon name='grid_view' className='text-title-md' />
                        </button>
                        <button
                            type='button'
                            className={cn(VIEW_BUTTON, view === 'list' ? SEGMENT_ON : SEGMENT_OFF)}
                            aria-label={t('view_list')}
                            title={t('view_list')}
                            aria-pressed={view === 'list'}
                            onClick={() => changeView('list')}
                        >
                            <Icon name='view_list' className='text-title-md' />
                        </button>
                    </div>
                </div>
            </section>

            <Slot name='dashboard.before' />

            {foldersFailed && (
                <DashboardNotice
                    title={t('folders_error_title')}
                    message={`${t('folders_error_description')} ${describeApiError(foldersQuery.error)}`}
                    onRetry={() => void foldersQuery.refetch()}
                    retrying={foldersQuery.isFetching}
                />
            )}
            {artworkFailed && (
                <DashboardNotice
                    title={t('artwork_error_title')}
                    message={`${t('artwork_error_description')} ${describeApiError(eggImages.isError ? eggImages.error : eggServers.error)}`}
                    onRetry={() => {
                        if (eggImages.isError) void eggImages.refetch();
                        if (eggServers.isError) void eggServers.refetch();
                    }}
                    retrying={eggImages.isFetching || eggServers.isFetching}
                />
            )}

            {model.loading ? (
                <div
                    role='status'
                    aria-busy='true'
                    aria-label={t('loading_servers')}
                    className='plasma-server-grid grid grid-cols-1 lg:grid-cols-2 gap-lg items-stretch'
                >
                    <ServerCardSkeleton />
                    <ServerCardSkeleton />
                </div>
            ) : showEmpty ? (
                serversEmpty ? (
                    <DashboardEmpty
                        icon='dns'
                        title={t('empty_title')}
                        description={t('empty_description')}
                        action={model.canCreateServers ? newServerLink : undefined}
                    />
                ) : (
                    <DashboardEmpty
                        icon='search'
                        title={t('empty_search_title', { query: needle })}
                        description={multiPage ? t('empty_search_description_page') : t('empty_search_description')}
                        action={clearSearchButton}
                    />
                )
            ) : (
                <DashboardRowContext.Provider value={rowActions}>
                    {visibleGroups.map((group) => (
                        <ServerGroup
                            key={group.key}
                            group={group}
                            paged={multiPage}
                            draggable={canDrag}
                            draggingUuid={drag?.uuid ?? null}
                            dropTarget={dropTarget}
                            isFolderOpen={folderOpen}
                            onToggleFolder={toggleFolder}
                            onStartServerDrag={onStartServerDrag}
                            onEndDrag={onEndDrag}
                            onDragOverServer={onDragOverServer}
                            onDropOnServer={onDropOnServer}
                            onDragOverGroup={onDragOverGroup}
                            onDropOnGroup={onDropOnGroup}
                            onNewSubfolder={(folder) => openCreateFolder(folder.id)}
                            onRenameFolder={openRenameFolder}
                            onDeleteFolder={openDeleteFolder}
                        />
                    ))}
                </DashboardRowContext.Provider>
            )}

            {!model.loading && pagination !== null && pagination.totalPages > 1 && (
                <nav aria-label={t('pager_label')} className='flex flex-wrap items-center justify-between gap-md'>
                    <span
                        className='font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        aria-live='polite'
                    >
                        {t('pager_status', {
                            page: pagination.currentPage,
                            pages: pagination.totalPages,
                        })}
                    </span>
                    <div className='flex items-center gap-xs'>
                        <button
                            type='button'
                            className={PAGER_BUTTON}
                            aria-label={t('pager_previous')}
                            title={t('pager_previous')}
                            disabled={pagination.currentPage <= 1}
                            onClick={() => goToPage(pagination.currentPage - 1)}
                        >
                            <ChevronLeft className='size-4' aria-hidden />
                        </button>
                        <button
                            type='button'
                            className={PAGER_BUTTON}
                            aria-label={t('pager_next')}
                            title={t('pager_next')}
                            disabled={pagination.currentPage >= pagination.totalPages}
                            onClick={() => goToPage(pagination.currentPage + 1)}
                        >
                            <ChevronRight className='size-4' aria-hidden />
                        </button>
                    </div>
                </nav>
            )}

            <Slot name='dashboard.after' />

            <FolderDialog
                open={folderDialog !== null}
                mode={folderDialog?.mode ?? 'create'}
                parentId={folderDialog?.parentId ?? null}
                folder={folderDialog?.folder ?? null}
                onClose={() => setFolderDialog(null)}
                onSaved={onFolderSaved}
            />
            <MoveServerDialog
                open={moving !== null}
                server={moving === null ? null : { id: moving.attributes.internal_id, name: moving.attributes.name }}
                folders={folders}
                currentFolderId={movingFolderId}
                initialDestination={movingFolderId}
                onClose={() => setMoving(null)}
                onConfirm={confirmMove}
            />
            <ConfirmDialog
                open={deleting !== null}
                onClose={() => {
                    if (!deletePending) setDeleting(null);
                }}
                title={deleting === null ? t('folder_delete') : t('delete_folder_title', { name: deleting.name })}
                description={t('delete_folder_description')}
                confirmLabel={t('delete_folder_confirm')}
                cancelLabel={t('cancel')}
                tone='danger'
                pending={deletePending}
                onConfirm={() => void confirmDelete()}
            >
                {deleteError !== '' && (
                    <p role='alert' className='plasma-form-error'>
                        {deleteError}
                    </p>
                )}
            </ConfirmDialog>
        </div>
    );
}
