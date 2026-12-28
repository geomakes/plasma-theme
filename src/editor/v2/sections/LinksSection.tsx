import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, GripVertical, ListTree, Plus, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { toast } from '@pterodactyl/sdk';
import { describeApiError } from '../../../core/api/request';
import { ConfirmDialog } from '../../../ui/ConfirmDialog';
import { EmptyState } from '../../../ui/EmptyState';
import { ErrorState } from '../../../ui/ErrorState';
import { Skeleton, SkeletonGroup } from '../../../ui/Skeleton';
import {
    deleteLink,
    fetchLinks,
    reorderLinks,
    resetLinks,
    updateLink,
    type AdminLink,
    type LinkScope,
    type ResettableLinkScope,
} from '../../editorApi';
import { Segmented } from '../kit';
import type { SectionProps } from '../types';
import { OUTLINE_BUTTON, PRIMARY_BUTTON, RESET_BUTTON, TOOLBAR_BUTTON } from './links/buttonStyles';
import LinkDialog, { type LinkDialogState } from './links/LinkDialog';
import { CategoryCard, TopLinkCard, sameSeed, type DragSeed, type LinkDrag } from './links/LinkItem';
import {
    LINK_QUERY_KEY,
    SCOPE_DESCRIPTIONS,
    SCOPE_LABELS,
    SCOPE_OPTIONS,
    byOrder,
    fieldsOf,
    matchesLink,
    orderWithHidden,
} from './links/linkModel';
import type { PreviewPage } from '../preview/previewTargets';
import { publishSavedChange } from '../../../core/liveSettings';

/*
 * Navigation & Links — the Stitch screen: scope tabs (Server Links, Dashboard, Account and
 * Everywhere), a drag-to-reorder hint with Add link / Add category, category cards with a count
 * badge and collapse chevron, link rows with a drag handle, label and visibility check, and a
 * sticky Reset to defaults footer.
 *
 * The editing logic is the old Links editor's: every link/category CRUD call, order (drag and
 * keyboard), visibility toggle, reset, validation, toast and search filter behaves the same.
 * Everywhere (`always`) keeps working and has no defaults to reset; badge rows stay untouched.
 */

const LINK_ROW_SKELETON = [0, 1, 2];

/** The page whose navigation draws each scope; "Everywhere" links are in all of them. */
const SCOPE_PREVIEW: Record<LinkScope, PreviewPage> = {
    server: 'server',
    dashboard: 'dashboard',
    account: 'account',
    always: 'dashboard',
};

export default function LinksSection({ search, onPreview }: SectionProps) {
    const queryClient = useQueryClient();
    const list = useQuery({
        queryKey: LINK_QUERY_KEY,
        queryFn: ({ signal }) => fetchLinks(signal),
    });
    const [scope, setScope] = useState<LinkScope>('server');
    const [dialog, setDialog] = useState<LinkDialogState | null>(null);
    const [removing, setRemoving] = useState<AdminLink | null>(null);
    const [resetOpen, setResetOpen] = useState<ResettableLinkScope | null>(null);
    const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<number>>(() => new Set());
    const [drag, setDrag] = useState<DragSeed | null>(null);
    const [over, setOver] = useState<DragSeed | null>(null);

    const term = search.trim().toLowerCase();
    const all = list.data ?? [];
    const topLevel = all.filter((link) => link.scope === scope && link.type !== 'badge').sort(byOrder);
    const visible = term === '' ? topLevel : topLevel.filter((link) => matchesLink(link, term));

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: LINK_QUERY_KEY });
        publishSavedChange({ content: true });
    };

    const toggle = useMutation({
        mutationFn: (link: AdminLink) => updateLink(link.id, { ...fieldsOf(link), enabled: !link.enabled }),
        onSuccess: (saved) => {
            toast.success(saved.enabled ? 'Link enabled.' : 'Link disabled.');
            refresh();
        },
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const reorder = useMutation({
        mutationFn: (input: { readonly ids: readonly number[]; readonly parentId: number | null }) =>
            reorderLinks(input.parentId === null ? orderWithHidden(topLevel, input.ids) : input.ids, input.parentId),
        onSuccess: () => refresh(),
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const remove = useMutation({
        mutationFn: (id: number) => deleteLink(id),
        onSuccess: () => {
            toast.success('Link deleted.');
            setRemoving(null);
            refresh();
        },
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const reset = useMutation({
        mutationFn: (target: ResettableLinkScope) => resetLinks(target),
        onSuccess: (_, target) => {
            toast.success(`Restored the default ${SCOPE_LABELS[target].toLowerCase()} links.`);
            setResetOpen(null);
            refresh();
        },
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const moveSibling = (siblings: readonly AdminLink[], index: number, delta: -1 | 1, parentId: number | null) => {
        const target = index + delta;
        const current = siblings[index];
        const other = siblings[target];
        if (current === undefined || other === undefined) return;
        const next = [...siblings];
        next[index] = other;
        next[target] = current;
        reorder.mutate({ ids: next.map((entry) => entry.id), parentId });
    };

    const moveTop = (index: number, delta: -1 | 1) => moveSibling(visible, index, delta, null);
    const moveChild = (category: AdminLink, index: number, delta: -1 | 1) =>
        moveSibling([...category.children].sort(byOrder), index, delta, category.id);

    const reorderAround = (
        items: readonly AdminLink[],
        activeId: number,
        targetId: number,
        parentId: number | null
    ) => {
        const activeIndex = items.findIndex((item) => item.id === activeId);
        const targetIndex = items.findIndex((item) => item.id === targetId);
        if (activeIndex < 0 || targetIndex < 0 || activeIndex === targetIndex) return;
        const ids = items.map((item) => item.id);
        const moved = ids.splice(activeIndex, 1)[0];
        if (moved === undefined) return;
        // The dragged item takes the slot of the item it was dropped on.
        ids.splice(ids.indexOf(targetId) + (activeIndex < targetIndex ? 1 : 0), 0, moved);
        reorder.mutate({ ids, parentId });
    };

    const dropOn = (source: DragSeed, target: DragSeed) => {
        if (source.kind !== target.kind || source.parentId !== target.parentId || source.id === target.id) return;
        if (source.kind === 'top') {
            reorderAround(visible, source.id, target.id, null);
            return;
        }
        const parent = visible.find((entry) => entry.id === source.parentId);
        if (parent === undefined) return;
        reorderAround([...parent.children].sort(byOrder), source.id, target.id, parent.id);
    };

    const canDropOn = (target: DragSeed): boolean =>
        drag !== null && drag.kind === target.kind && drag.parentId === target.parentId && drag.id !== target.id;

    const dragApi: LinkDrag = {
        drag,
        over,
        start: (seed, event) => {
            event.stopPropagation();
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', `${seed.kind}:${seed.id}`);
            setDrag(seed);
            setOver(null);
        },
        end: () => {
            setDrag(null);
            setOver(null);
        },
        overTarget: (seed, event) => {
            if (!canDropOn(seed)) return;
            event.preventDefault();
            event.stopPropagation();
            event.dataTransfer.dropEffect = 'move';
            if (!sameSeed(over, seed)) setOver(seed);
        },
        drop: (seed, event) => {
            if (drag === null || !canDropOn(seed)) return;
            event.preventDefault();
            event.stopPropagation();
            const source = drag;
            setDrag(null);
            setOver(null);
            dropOn(source, seed);
        },
    };

    const toggleCollapsed = (id: number) => {
        setCollapsedIds((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const openCreate = (kind: 'link' | 'dropdown') => setDialog({ mode: 'create', scope, parentId: null, kind });
    const resetTarget: ResettableLinkScope | null = scope === 'always' ? null : scope;
    // With no items in the scope the empty state already offers the reset action.
    const footerReset: ResettableLinkScope | null =
        resetTarget !== null && !(list.isSuccess && topLevel.length === 0) ? resetTarget : null;

    const body = list.isPending ? (
        <SkeletonGroup label='Loading navigation links' className='flex flex-col gap-md'>
            {LINK_ROW_SKELETON.map((index) => (
                <div
                    key={index}
                    className='flex flex-col gap-xs rounded-md border border-light-outline bg-light-surface-container p-sm dark:border-dark-outline dark:bg-dark-surface-container'
                >
                    <div className='flex items-center gap-sm px-xs py-xs'>
                        <Skeleton className='size-6 rounded-sm' />
                        <Skeleton className='h-4 w-32 rounded-sm' />
                        <Skeleton className='ml-auto size-5 rounded-full' />
                    </div>
                    <Skeleton className='h-8 w-full rounded-sm' />
                    <Skeleton className='h-8 w-full rounded-sm' />
                </div>
            ))}
        </SkeletonGroup>
    ) : list.isError ? (
        <ErrorState
            message={describeApiError(list.error)}
            onRetry={() => void list.refetch()}
            retrying={list.isFetching}
        />
    ) : topLevel.length === 0 ? (
        <EmptyState
            icon={ListTree}
            title={`No ${SCOPE_LABELS[scope].toLowerCase()} links yet`}
            description={
                resetTarget === null
                    ? 'Add a link or a category to put it in the every-area navigation.'
                    : 'Add a link or a category, or restore the default navigation for this scope.'
            }
            action={
                <div className='flex flex-wrap items-center justify-center gap-sm'>
                    <button type='button' className={PRIMARY_BUTTON} onClick={() => openCreate('link')}>
                        <Plus className='size-4' aria-hidden />
                        Add link
                    </button>
                    {resetTarget !== null && (
                        <button type='button' className={OUTLINE_BUTTON} onClick={() => setResetOpen(resetTarget)}>
                            <RotateCcw className='size-4' aria-hidden />
                            Reset to defaults
                        </button>
                    )}
                </div>
            }
            size='compact'
        />
    ) : visible.length === 0 ? (
        <p className='rounded-md border border-dashed border-light-outline bg-light-surface-container/60 px-md py-lg text-center font-body text-body-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container/60 dark:text-dark-on-surface-variant'>
            No links match “{search.trim()}”.
        </p>
    ) : (
        <ul className='flex flex-col gap-md' aria-label={`${SCOPE_LABELS[scope]} links`}>
            {visible.map((link, index) => {
                if (link.type === 'dropdown') {
                    const children = [...link.children].sort(byOrder);
                    const expanded = term !== '' || !collapsedIds.has(link.id);

                    return (
                        <CategoryCard
                            key={link.id}
                            category={link}
                            index={index}
                            count={visible.length}
                            children={children}
                            expanded={expanded}
                            reordering={reorder.isPending}
                            toggling={toggle.isPending}
                            drag={dragApi}
                            onToggleExpanded={() => toggleCollapsed(link.id)}
                            onMove={(delta) => moveTop(index, delta)}
                            onToggle={() => toggle.mutate(link)}
                            onEdit={() => setDialog({ mode: 'edit', link })}
                            onDelete={() => setRemoving(link)}
                            onMoveChild={(childIndex, delta) => moveChild(link, childIndex, delta)}
                            onToggleChild={(child) => toggle.mutate(child)}
                            onEditChild={(child) => setDialog({ mode: 'edit', link: child })}
                            onDeleteChild={(child) => setRemoving(child)}
                            onAddLink={() => setDialog({ mode: 'create', scope, parentId: link.id, kind: 'link' })}
                        />
                    );
                }

                return (
                    <TopLinkCard
                        key={link.id}
                        link={link}
                        index={index}
                        count={visible.length}
                        reordering={reorder.isPending}
                        toggling={toggle.isPending}
                        drag={dragApi}
                        onMove={(delta) => moveTop(index, delta)}
                        onToggle={() => toggle.mutate(link)}
                        onEdit={() => setDialog({ mode: 'edit', link })}
                        onDelete={() => setRemoving(link)}
                    />
                );
            })}
        </ul>
    );

    return (
        <div className='flex min-h-full flex-col'>
            <div className='flex flex-1 flex-col gap-md p-lg'>
                <div className='flex flex-col gap-sm'>
                    <Segmented
                        label='Navigation link scopes'
                        value={scope}
                        options={SCOPE_OPTIONS}
                        onChange={(next) => {
                            setScope(next);
                            onPreview({ page: SCOPE_PREVIEW[next] });
                        }}
                    />
                    <div className='flex items-start justify-between gap-sm'>
                        <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {SCOPE_DESCRIPTIONS[scope]}
                        </p>
                        {list.isSuccess && (
                            <span
                                className='mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-light-surface-container-high px-xs font-mono text-mono-sm text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant'
                                title={`${topLevel.length} top-level ${topLevel.length === 1 ? 'item' : 'items'} in this scope`}
                            >
                                {topLevel.length}
                            </span>
                        )}
                    </div>
                </div>

                <div className='flex flex-wrap items-center justify-between gap-sm'>
                    <span className='flex items-center gap-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        <GripVertical className='size-4' aria-hidden />
                        Drag items to reorder
                    </span>
                    <div className='flex items-center gap-xs'>
                        <button type='button' className={TOOLBAR_BUTTON} onClick={() => openCreate('link')}>
                            <Plus className='size-4 text-light-primary dark:text-dark-primary-text' aria-hidden />
                            Add link
                        </button>
                        <button type='button' className={TOOLBAR_BUTTON} onClick={() => openCreate('dropdown')}>
                            <FolderPlus className='size-4 text-light-primary dark:text-dark-primary-text' aria-hidden />
                            Add category
                        </button>
                    </div>
                </div>

                {body}
            </div>

            {footerReset !== null && (
                <div className='sticky bottom-0 z-10 flex items-center justify-between gap-sm border-t border-light-outline bg-light-surface-container/90 px-lg py-md backdrop-blur-md dark:border-dark-outline dark:bg-dark-surface-container/90'>
                    <button
                        type='button'
                        className={RESET_BUTTON}
                        title={`Reset the ${SCOPE_LABELS[scope]} links to Plasma's defaults`}
                        onClick={() => setResetOpen(footerReset)}
                    >
                        <RotateCcw className='size-4' aria-hidden />
                        Reset to defaults
                    </button>
                    <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {SCOPE_LABELS[scope]} links only
                    </span>
                </div>
            )}

            {dialog !== null && (
                <LinkDialog
                    key={
                        dialog.mode === 'create'
                            ? `new-${dialog.kind}-${dialog.parentId ?? 'top'}`
                            : `edit-${dialog.link.id}`
                    }
                    state={dialog}
                    onClose={() => setDialog(null)}
                    onSaved={refresh}
                />
            )}

            <ConfirmDialog
                open={removing !== null}
                onClose={() => {
                    if (!remove.isPending) setRemoving(null);
                }}
                title={
                    removing === null
                        ? 'Delete link?'
                        : removing.type === 'dropdown'
                          ? `Delete the ${removing.label} category?`
                          : `Delete ${removing.label}?`
                }
                description={
                    removing?.type === 'dropdown'
                        ? 'Its links are deleted too. This cannot be undone.'
                        : 'The link is removed from the navigation. This cannot be undone.'
                }
                confirmLabel={removing?.type === 'dropdown' ? 'Delete category' : 'Delete link'}
                tone='danger'
                pending={remove.isPending}
                onConfirm={() => {
                    if (removing !== null) remove.mutate(removing.id);
                }}
            />

            <ConfirmDialog
                open={resetOpen !== null}
                onClose={() => {
                    if (!reset.isPending) setResetOpen(null);
                }}
                title={
                    resetOpen === null
                        ? 'Reset links to defaults?'
                        : `Reset ${SCOPE_LABELS[resetOpen]} links to defaults?`
                }
                description="Replaces the top-level links of this scope with Plasma's defaults. Custom links in this scope are removed; page badges are kept. Other scopes do not change."
                confirmLabel='Reset to defaults'
                tone='warning'
                pending={reset.isPending}
                onConfirm={() => {
                    if (resetOpen !== null) reset.mutate(resetOpen);
                }}
            />
        </div>
    );
}
