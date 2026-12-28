import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from '@pterodactyl/sdk';
import type { FileManagerEntry, FileManagerModel } from '@pterodactyl/sdk/theme';
import { readServerPages, useProviderConfig } from '../core/config';
import { useT } from '../i18n';
import { apiErrorMessage } from './apiError';
import {
    DEFAULT_FILE_SORT,
    filterByName,
    nextSort,
    sortEntries,
    type FileKind,
    type FileSort,
    type FileSortKey,
    type FileViewMode,
} from './fileBrowser';
import { FileDialogs } from './FileDialogs';
import { deleteFromTrash, listTrash, moveToTrash, restoreFromTrash, type TrashedFile } from './trashApi';

/** Literal token for permanent deletions of several items; single items are confirmed by name. */
export const PERMANENT_DELETE_TOKEN = 'DELETE';

export type FileDialogState =
    | { readonly kind: 'new-folder' }
    | { readonly kind: 'rename'; readonly name: string; readonly entryKind: FileKind }
    | { readonly kind: 'move'; readonly names: readonly string[] }
    | { readonly kind: 'chmod'; readonly names: readonly string[] }
    | { readonly kind: 'trash'; readonly names: readonly string[] }
    | { readonly kind: 'delete'; readonly names: readonly string[] }
    | { readonly kind: 'trash-delete'; readonly names: readonly string[] }
    | { readonly kind: 'empty-trash'; readonly names: readonly string[] }
    | null;

export interface TrashBrowserState {
    readonly open: boolean;
    /** Every item in `/plasma_trash`, before search and sort. */
    readonly all: readonly TrashedFile[];
    readonly loading: boolean;
    readonly error: string | null;
    readonly busy: boolean;
    readonly selection: readonly string[];
    readonly autoDeleteHours: number;
}

export interface FileBrowserValue {
    readonly view: FileViewMode;
    readonly setView: (view: FileViewMode) => void;
    readonly query: string;
    readonly setQuery: (query: string) => void;
    readonly sort: FileSort;
    readonly toggleSort: (key: FileSortKey) => void;
    /** The current folder's entries after search and sort. */
    readonly entries: readonly FileManagerEntry[];
    /** The trash's items after search and sort. */
    readonly trashEntries: readonly TrashedFile[];
    /** True when the provider config enables the trash and the user may move items to it. */
    readonly trashEnabled: boolean;
    readonly trash: TrashBrowserState;
    readonly dialog: FileDialogState;
    readonly closeDialog: () => void;
    readonly openTrash: () => void;
    readonly closeTrash: () => void;
    readonly reloadTrash: () => void;
    readonly setTrashSelection: (names: readonly string[]) => void;
    readonly requestNewFolder: () => void;
    readonly requestRename: (name: string, entryKind: FileKind) => void;
    readonly requestMove: (names: readonly string[]) => void;
    readonly requestChmod: (names: readonly string[]) => void;
    readonly requestDelete: (names: readonly string[]) => void;
    readonly requestTrashDelete: (names: readonly string[]) => void;
    readonly requestEmptyTrash: () => void;
    /** Restores items from the trash; failures are reported as a toast with the server's reason. */
    readonly restore: (names: readonly string[]) => Promise<void>;
    /** Dialog submissions; reject with a displayable message and close on success. */
    readonly createFolder: (name: string) => Promise<void>;
    readonly renameEntry: (from: string, to: string) => Promise<void>;
    readonly moveEntries: (names: readonly string[], to: string) => Promise<void>;
    readonly chmodEntries: (files: readonly { readonly file: string; readonly mode: string }[]) => Promise<void>;
    readonly trashNames: (names: readonly string[]) => Promise<void>;
    readonly deleteNames: (names: readonly string[]) => Promise<void>;
    readonly deleteTrashNames: (names: readonly string[], empty: boolean) => Promise<void>;
    /** Runs a core file action that reports its own result through the panel (copy, archive, extract…). */
    readonly runEntryAction: (task: () => Promise<void>) => Promise<void>;
}

const FileBrowserContext = createContext<FileBrowserValue | null>(null);

export function useFileBrowser(): FileBrowserValue | null {
    return useContext(FileBrowserContext);
}

interface FileBrowserProviderProps {
    readonly model: FileManagerModel;
    readonly children: ReactNode;
}

function failure(cause: unknown, fallback: string, permissionDenied: string): Error {
    return new Error(apiErrorMessage(cause, fallback, permissionDenied));
}

/**
 * Owns the browser's presentation state (view mode, search, sort, trash panel and dialogs) so the
 * toolbar, list and selection views stay presentational while sharing one model. Every mutation
 * goes through `model.actions` or the Plasma trash endpoints; core reports the results of its own
 * actions, so only trash calls toast success here.
 */
export function FileBrowserProvider({ model, children }: FileBrowserProviderProps) {
    const { t } = useT('files');
    const serverPages = readServerPages(useProviderConfig());
    const serverUuid = model.slot.server.attributes.uuid;
    const canTrash = serverPages.trash.enabled && model.permissions.update && model.permissions.delete;

    const [view, setView] = useState<FileViewMode>('list');
    const [query, setQuery] = useState('');
    const [sort, setSort] = useState<FileSort>(DEFAULT_FILE_SORT);
    const [dialog, setDialog] = useState<FileDialogState>(null);

    const [trashOpen, setTrashOpen] = useState(false);
    const [trashFiles, setTrashFiles] = useState<readonly TrashedFile[]>([]);
    const [trashLoading, setTrashLoading] = useState(false);
    const [trashError, setTrashError] = useState<string | null>(null);
    const [trashBusy, setTrashBusy] = useState(false);
    const [trashSelection, setTrashSelectionState] = useState<readonly string[]>([]);
    const trashSequence = useRef(0);

    useEffect(() => {
        setQuery('');
    }, [model.directory]);

    const loadTrash = useCallback(async () => {
        const sequence = ++trashSequence.current;
        setTrashLoading(true);
        setTrashError(null);

        try {
            const files = await listTrash(serverUuid);
            if (sequence !== trashSequence.current) return;
            setTrashFiles(files);
            setTrashSelectionState((current) => current.filter((name) => files.some((file) => file.name === name)));
        } catch (cause) {
            if (sequence !== trashSequence.current) return;
            setTrashError(apiErrorMessage(cause, t('trash_load_failed'), t('permission_denied')));
        } finally {
            if (sequence === trashSequence.current) setTrashLoading(false);
        }
    }, [serverUuid, t]);

    // A trash request that settles after leaving the panel is dropped.
    useEffect(() => {
        if (!trashOpen) trashSequence.current += 1;
    }, [trashOpen]);

    const openTrash = useCallback(() => {
        if (!canTrash) return;
        setQuery('');
        setTrashSelectionState([]);
        setTrashOpen(true);
        void loadTrash();
    }, [canTrash, loadTrash]);

    const refreshListing = useCallback(() => {
        void model.actions.refresh().catch(() => undefined);
    }, [model.actions]);

    const closeTrash = useCallback(() => {
        setTrashOpen(false);
        setTrashSelectionState([]);
        setQuery('');
        refreshListing();
    }, [refreshListing]);

    const reloadTrash = useCallback(() => {
        void loadTrash();
    }, [loadTrash]);

    const setTrashSelection = useCallback((names: readonly string[]) => {
        setTrashSelectionState([...new Set(names)]);
    }, []);

    const entries = useMemo(() => sortEntries(filterByName(model.entries, query), sort), [model.entries, query, sort]);
    const trashEntries = useMemo(() => sortEntries(filterByName(trashFiles, query), sort), [trashFiles, query, sort]);

    const toggleSort = useCallback((key: FileSortKey) => {
        setSort((current) => nextSort(current, key));
    }, []);

    const closeDialog = useCallback(() => setDialog(null), []);

    const requestNewFolder = useCallback(() => setDialog({ kind: 'new-folder' }), []);

    const requestRename = useCallback((name: string, entryKind: FileKind) => {
        setDialog({ kind: 'rename', name, entryKind });
    }, []);

    const requestMove = useCallback((names: readonly string[]) => {
        if (names.length === 0) return;
        setDialog({ kind: 'move', names: [...names] });
    }, []);

    const requestChmod = useCallback((names: readonly string[]) => {
        if (names.length === 0) return;
        setDialog({ kind: 'chmod', names: [...names] });
    }, []);

    const requestDelete = useCallback(
        (names: readonly string[]) => {
            if (names.length === 0) return;
            setDialog({ kind: canTrash ? 'trash' : 'delete', names: [...names] });
        },
        [canTrash]
    );

    const requestTrashDelete = useCallback((names: readonly string[]) => {
        if (names.length === 0) return;
        setDialog({ kind: 'trash-delete', names: [...names] });
    }, []);

    const requestEmptyTrash = useCallback(() => {
        if (trashFiles.length === 0) return;
        setDialog({ kind: 'empty-trash', names: trashFiles.map((file) => file.name) });
    }, [trashFiles]);

    const createFolder = useCallback(
        async (name: string) => {
            try {
                await model.actions.createDirectory(name);
            } catch (cause) {
                throw failure(cause, t('create_folder_failed'), t('permission_denied'));
            }
            setDialog(null);
        },
        [model.actions, t]
    );

    const renameEntry = useCallback(
        async (from: string, to: string) => {
            try {
                await model.actions.rename([{ from, to }]);
            } catch (cause) {
                throw failure(cause, t('rename_failed'), t('permission_denied'));
            }
            setDialog(null);
        },
        [model.actions, t]
    );

    const moveEntries = useCallback(
        async (names: readonly string[], to: string) => {
            try {
                await model.actions.move(names, to);
            } catch (cause) {
                throw failure(cause, t('move_failed'), t('permission_denied'));
            }
            setDialog(null);
        },
        [model.actions, t]
    );

    const chmodEntries = useCallback(
        async (files: readonly { readonly file: string; readonly mode: string }[]) => {
            try {
                await model.actions.chmod(files);
            } catch (cause) {
                throw failure(cause, t('chmod_failed'), t('permission_denied'));
            }
            setDialog(null);
        },
        [model.actions, t]
    );

    const trashNames = useCallback(
        async (names: readonly string[]) => {
            try {
                await moveToTrash(serverUuid, model.directory, names);
            } catch (cause) {
                throw failure(cause, t('trash_failed'), t('permission_denied'));
            }
            model.actions.select([]);
            setDialog(null);
            toast.success(t('moved_to_trash'));
            try {
                await model.actions.refresh();
            } catch {
                // The item is already in the trash; the listing shows the last known state until refreshed.
            }
        },
        [model.actions, model.directory, serverUuid, t]
    );

    const deleteNames = useCallback(
        async (names: readonly string[]) => {
            try {
                await model.actions.remove(names);
            } catch (cause) {
                throw failure(cause, t('delete_failed'), t('permission_denied'));
            }
            setDialog(null);
        },
        [model.actions, t]
    );

    const deleteTrashNames = useCallback(
        async (names: readonly string[], empty: boolean) => {
            setTrashBusy(true);
            try {
                await deleteFromTrash(serverUuid, names);
            } catch (cause) {
                throw failure(
                    cause,
                    empty ? t('trash_empty_failed') : t('trash_delete_failed'),
                    t('permission_denied')
                );
            } finally {
                setTrashBusy(false);
            }
            setTrashSelectionState((current) => current.filter((name) => !names.includes(name)));
            setDialog(null);
            toast.success(t('trash_deleted'));
            await loadTrash();
        },
        [serverUuid, t, loadTrash]
    );

    const restore = useCallback(
        async (names: readonly string[]) => {
            if (names.length === 0) return;
            setTrashBusy(true);
            try {
                await restoreFromTrash(serverUuid, names);
            } catch (cause) {
                toast.error(apiErrorMessage(cause, t('trash_restore_failed'), t('permission_denied')));
                setTrashBusy(false);
                return;
            }
            setTrashSelectionState((current) => current.filter((name) => !names.includes(name)));
            toast.success(t('trash_restored'));
            await loadTrash();
            refreshListing();
            setTrashBusy(false);
        },
        [serverUuid, t, loadTrash, refreshListing]
    );

    const runEntryAction = useCallback(async (task: () => Promise<void>) => {
        try {
            await task();
        } catch {
            // Core already showed the failure; the row action simply ends.
        }
    }, []);

    const value = useMemo<FileBrowserValue>(
        () => ({
            view,
            setView,
            query,
            setQuery,
            sort,
            toggleSort,
            entries,
            trashEntries,
            trashEnabled: canTrash,
            trash: {
                open: trashOpen,
                all: trashFiles,
                loading: trashLoading,
                error: trashError,
                busy: trashBusy,
                selection: trashSelection,
                autoDeleteHours: serverPages.trash.autoDeleteHours,
            },
            dialog,
            closeDialog,
            openTrash,
            closeTrash,
            reloadTrash,
            setTrashSelection,
            requestNewFolder,
            requestRename,
            requestMove,
            requestChmod,
            requestDelete,
            requestTrashDelete,
            requestEmptyTrash,
            restore,
            createFolder,
            renameEntry,
            moveEntries,
            chmodEntries,
            trashNames,
            deleteNames,
            deleteTrashNames,
            runEntryAction,
        }),
        [
            view,
            query,
            sort,
            toggleSort,
            entries,
            trashEntries,
            canTrash,
            trashOpen,
            trashFiles,
            trashLoading,
            trashError,
            trashBusy,
            trashSelection,
            serverPages.trash.autoDeleteHours,
            dialog,
            closeDialog,
            openTrash,
            closeTrash,
            reloadTrash,
            setTrashSelection,
            requestNewFolder,
            requestRename,
            requestMove,
            requestChmod,
            requestDelete,
            requestTrashDelete,
            requestEmptyTrash,
            restore,
            createFolder,
            renameEntry,
            moveEntries,
            chmodEntries,
            trashNames,
            deleteNames,
            deleteTrashNames,
            runEntryAction,
        ]
    );

    return (
        <FileBrowserContext value={value}>
            {children}
            <FileDialogs model={model} browser={value} />
        </FileBrowserContext>
    );
}
