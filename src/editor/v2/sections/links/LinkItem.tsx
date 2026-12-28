import {
    ArrowDown,
    ArrowUp,
    Check,
    ChevronDown,
    ExternalLink,
    GripVertical,
    Lock,
    Pencil,
    Plus,
    Trash2,
    type LucideIcon,
} from 'lucide-react';
import { useId, type DragEvent } from 'react';
import type { AdminLink } from '../../../editorApi';
import { glyphFor, permissionLabel } from './linkModel';
import { cn } from '../../../../ui/cn';

/*
 * The Stitch list pieces: category cards (drag handle, label, count badge, visibility check,
 * collapse chevron, child rows and the add-link footer) and top-level link rows. Drag-and-drop
 * reorders with the grip; the up/down buttons in each row are the keyboard path.
 */

export interface DragSeed {
    readonly kind: 'top' | 'child';
    readonly id: number;
    /** The category a child belongs to; null for top-level cards and links. */
    readonly parentId: number | null;
}

export function sameSeed(left: DragSeed | null, right: DragSeed | null): boolean {
    if (left === null || right === null) return false;

    return left.kind === right.kind && left.id === right.id && left.parentId === right.parentId;
}

/** Drag state shared by every card and row; handlers stop propagation so nested rows win. */
export interface LinkDrag {
    readonly drag: DragSeed | null;
    readonly over: DragSeed | null;
    readonly start: (seed: DragSeed, event: DragEvent<HTMLElement>) => void;
    readonly end: () => void;
    readonly overTarget: (seed: DragSeed, event: DragEvent<HTMLElement>) => void;
    readonly drop: (seed: DragSeed, event: DragEvent<HTMLElement>) => void;
}

const ROW_ACTION_REVEAL =
    'opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100';

const FOCUS_RING =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/40 dark:focus-visible:ring-dark-primary/40';

function DragHandle({
    seed,
    drag,
    busy,
}: {
    readonly seed: DragSeed;
    readonly drag: LinkDrag;
    readonly busy: boolean;
}) {
    return (
        <span
            draggable={!busy}
            aria-hidden='true'
            title='Drag to reorder'
            onDragStart={(event) => drag.start(seed, event)}
            onDragEnd={drag.end}
            className={cn(
                'flex size-6 shrink-0 cursor-grab items-center justify-center rounded-sm text-light-on-surface-variant transition-colors active:cursor-grabbing dark:text-dark-on-surface-variant',
                busy && 'cursor-default opacity-40'
            )}
        >
            <GripVertical className='size-4' aria-hidden />
        </span>
    );
}

function VisibilityToggle({
    label,
    enabled,
    busy,
    onToggle,
}: {
    readonly label: string;
    readonly enabled: boolean;
    readonly busy: boolean;
    readonly onToggle: () => void;
}) {
    return (
        <button
            type='button'
            role='switch'
            aria-checked={enabled}
            aria-label={`Toggle ${label}`}
            title={enabled ? `Disable ${label}` : `Enable ${label}`}
            disabled={busy}
            onClick={onToggle}
            className={cn(
                'flex size-5 shrink-0 items-center justify-center rounded-sm border transition-colors disabled:opacity-50',
                FOCUS_RING,
                enabled
                    ? 'border-light-primary bg-light-primary text-light-on-primary dark:border-dark-primary dark:bg-dark-primary dark:text-dark-on-primary'
                    : 'border-light-outline bg-light-surface text-transparent hover:border-light-primary/60 dark:border-dark-outline dark:bg-dark-surface dark:hover:border-dark-primary/60'
            )}
        >
            <Check className='size-3.5' aria-hidden />
        </button>
    );
}

function IconAction({
    label,
    icon: Icon,
    onClick,
    disabled = false,
    tone = 'neutral',
}: {
    readonly label: string;
    readonly icon: LucideIcon;
    readonly onClick: () => void;
    readonly disabled?: boolean;
    readonly tone?: 'neutral' | 'danger';
}) {
    return (
        <button
            type='button'
            aria-label={label}
            title={label}
            disabled={disabled}
            onClick={onClick}
            className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-sm transition-colors disabled:opacity-30',
                FOCUS_RING,
                tone === 'danger'
                    ? 'text-light-on-surface-variant hover:bg-light-error/10 hover:text-light-error dark:text-dark-on-surface-variant dark:hover:bg-dark-error/10 dark:hover:text-dark-error'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface'
            )}
        >
            <Icon className='size-3.5' aria-hidden />
        </button>
    );
}

interface RowActionsProps {
    readonly label: string;
    readonly first: boolean;
    readonly last: boolean;
    readonly busy: boolean;
    readonly onMoveUp: () => void;
    readonly onMoveDown: () => void;
    readonly onEdit: () => void;
    readonly onDelete: () => void;
    readonly className?: string;
}

function RowActions({ label, first, last, busy, onMoveUp, onMoveDown, onEdit, onDelete, className }: RowActionsProps) {
    return (
        <div className={cn('flex shrink-0 items-center gap-0.5', className)}>
            <IconAction label={`Move ${label} up`} icon={ArrowUp} disabled={first || busy} onClick={onMoveUp} />
            <IconAction label={`Move ${label} down`} icon={ArrowDown} disabled={last || busy} onClick={onMoveDown} />
            <IconAction label={`Edit ${label}`} icon={Pencil} onClick={onEdit} />
            <IconAction label={`Delete ${label}`} icon={Trash2} tone='danger' onClick={onDelete} />
        </div>
    );
}

interface RowContentProps {
    readonly link: AdminLink;
    readonly seed: DragSeed;
    readonly drag: LinkDrag;
    readonly index: number;
    readonly count: number;
    readonly reordering: boolean;
    readonly toggling: boolean;
    readonly onMove: (delta: -1 | 1) => void;
    readonly onToggle: () => void;
    readonly onEdit: () => void;
    readonly onDelete: () => void;
}

function RowContent({
    link,
    seed,
    drag,
    index,
    count,
    reordering,
    toggling,
    onMove,
    onToggle,
    onEdit,
    onDelete,
}: RowContentProps) {
    const Glyph = glyphFor(link);
    const permission = permissionLabel(link.permission);
    const details = [
        link.url,
        permission === null ? null : `requires ${permission} permission`,
        link.new_tab ? 'opens in a new tab' : null,
    ].filter((part): part is string => part !== null && part !== '');
    const detailTitle = details.length === 0 ? link.label : `${link.label} — ${details.join(' · ')}`;

    return (
        <>
            <DragHandle seed={seed} drag={drag} busy={reordering} />
            <span
                className='flex size-5 shrink-0 items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant'
                aria-hidden='true'
            >
                <Glyph className='size-4' />
            </span>
            <span className='flex min-w-0 flex-1 items-center gap-xs'>
                <span
                    className={cn(
                        'truncate font-label text-label-sm',
                        link.enabled
                            ? 'text-light-on-surface dark:text-dark-on-surface'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    )}
                    title={detailTitle}
                >
                    {link.label}
                </span>
                {link.new_tab && (
                    <span
                        className='shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        title='Opens in a new tab'
                    >
                        <ExternalLink className='size-3.5' aria-hidden />
                        <span className='sr-only'>Opens in a new tab</span>
                    </span>
                )}
                {permission !== null && (
                    <span
                        className='shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        title={`Requires ${permission} permission`}
                    >
                        <Lock className='size-3.5' aria-hidden />
                        <span className='sr-only'>Requires {permission} permission</span>
                    </span>
                )}
            </span>
            <RowActions
                className={ROW_ACTION_REVEAL}
                label={link.label}
                first={index === 0}
                last={index === count - 1}
                busy={reordering}
                onMoveUp={() => onMove(-1)}
                onMoveDown={() => onMove(1)}
                onEdit={onEdit}
                onDelete={onDelete}
            />
            <VisibilityToggle label={link.label} enabled={link.enabled} busy={toggling} onToggle={onToggle} />
        </>
    );
}

interface ChildRowProps {
    readonly child: AdminLink;
    readonly parentId: number;
    readonly index: number;
    readonly count: number;
    readonly reordering: boolean;
    readonly toggling: boolean;
    readonly drag: LinkDrag;
    readonly onMove: (delta: -1 | 1) => void;
    readonly onToggle: () => void;
    readonly onEdit: () => void;
    readonly onDelete: () => void;
}

function ChildRow({
    child,
    parentId,
    index,
    count,
    reordering,
    toggling,
    drag,
    onMove,
    onToggle,
    onEdit,
    onDelete,
}: ChildRowProps) {
    const seed: DragSeed = { kind: 'child', id: child.id, parentId };
    const dragging = sameSeed(drag.drag, seed);
    const target = sameSeed(drag.over, seed) && !dragging;

    return (
        <li
            onDragOver={(event) => drag.overTarget(seed, event)}
            onDrop={(event) => drag.drop(seed, event)}
            className={cn(
                'group flex items-center gap-xs rounded-sm border bg-light-surface px-sm py-xs transition-colors dark:bg-dark-surface',
                target
                    ? 'border-light-primary ring-1 ring-light-primary/30 dark:border-dark-primary dark:ring-dark-primary/40'
                    : 'border-light-outline hover:border-light-primary/50 dark:border-dark-outline dark:hover:border-dark-primary/50',
                dragging && 'opacity-60'
            )}
        >
            <RowContent
                link={child}
                seed={seed}
                drag={drag}
                index={index}
                count={count}
                reordering={reordering}
                toggling={toggling}
                onMove={onMove}
                onToggle={onToggle}
                onEdit={onEdit}
                onDelete={onDelete}
            />
        </li>
    );
}

export interface TopLinkCardProps {
    readonly link: AdminLink;
    readonly index: number;
    readonly count: number;
    readonly reordering: boolean;
    readonly toggling: boolean;
    readonly drag: LinkDrag;
    readonly onMove: (delta: -1 | 1) => void;
    readonly onToggle: () => void;
    readonly onEdit: () => void;
    readonly onDelete: () => void;
}

/** A top-level link that is not a category: the card holds one Stitch row. */
export function TopLinkCard({
    link,
    index,
    count,
    reordering,
    toggling,
    drag,
    onMove,
    onToggle,
    onEdit,
    onDelete,
}: TopLinkCardProps) {
    const seed: DragSeed = { kind: 'top', id: link.id, parentId: null };
    const dragging = sameSeed(drag.drag, seed);
    const target = sameSeed(drag.over, seed) && !dragging;

    return (
        <li
            onDragOver={(event) => drag.overTarget(seed, event)}
            onDrop={(event) => drag.drop(seed, event)}
            className={cn(
                'group rounded-md border bg-light-surface-container p-sm transition-colors dark:bg-dark-surface-container',
                target
                    ? 'border-light-primary ring-1 ring-light-primary/30 dark:border-dark-primary dark:ring-dark-primary/40'
                    : 'border-light-outline dark:border-dark-outline',
                dragging && 'opacity-60'
            )}
        >
            <div className='flex items-center gap-xs rounded-sm border border-light-outline bg-light-surface px-sm py-xs transition-colors group-hover:border-light-primary/50 dark:border-dark-outline dark:bg-dark-surface dark:group-hover:border-dark-primary/50'>
                <RowContent
                    link={link}
                    seed={seed}
                    drag={drag}
                    index={index}
                    count={count}
                    reordering={reordering}
                    toggling={toggling}
                    onMove={onMove}
                    onToggle={onToggle}
                    onEdit={onEdit}
                    onDelete={onDelete}
                />
            </div>
        </li>
    );
}

export interface CategoryCardProps {
    readonly category: AdminLink;
    readonly index: number;
    readonly count: number;
    readonly children: readonly AdminLink[];
    readonly expanded: boolean;
    readonly reordering: boolean;
    readonly toggling: boolean;
    readonly drag: LinkDrag;
    readonly onToggleExpanded: () => void;
    readonly onMove: (delta: -1 | 1) => void;
    readonly onToggle: () => void;
    readonly onEdit: () => void;
    readonly onDelete: () => void;
    readonly onMoveChild: (childIndex: number, delta: -1 | 1) => void;
    readonly onToggleChild: (child: AdminLink) => void;
    readonly onEditChild: (child: AdminLink) => void;
    readonly onDeleteChild: (child: AdminLink) => void;
    readonly onAddLink: () => void;
}

/** A top-level dropdown category: header with count and chevron, then its child link rows. */
export function CategoryCard({
    category,
    index,
    count,
    children,
    expanded,
    reordering,
    toggling,
    drag,
    onToggleExpanded,
    onMove,
    onToggle,
    onEdit,
    onDelete,
    onMoveChild,
    onToggleChild,
    onEditChild,
    onDeleteChild,
    onAddLink,
}: CategoryCardProps) {
    const bodyId = useId();
    const seed: DragSeed = { kind: 'top', id: category.id, parentId: null };
    const dragging = sameSeed(drag.drag, seed);
    const target = sameSeed(drag.over, seed) && !dragging;
    const Glyph = glyphFor(category);
    const countLabel = `${children.length} ${children.length === 1 ? 'link' : 'links'}`;

    return (
        <li
            onDragOver={(event) => drag.overTarget(seed, event)}
            onDrop={(event) => drag.drop(seed, event)}
            className={cn(
                'overflow-hidden rounded-md border bg-light-surface-container transition-colors dark:bg-dark-surface-container',
                target
                    ? 'border-light-primary ring-1 ring-light-primary/30 dark:border-dark-primary dark:ring-dark-primary/40'
                    : 'border-light-outline dark:border-dark-outline',
                dragging && 'opacity-60'
            )}
        >
            <div
                className={cn(
                    'flex items-center gap-xs px-md py-sm',
                    expanded &&
                        'border-b border-light-outline bg-light-surface-container-high/40 dark:border-dark-outline dark:bg-dark-surface-container-high/40'
                )}
            >
                <DragHandle seed={seed} drag={drag} busy={reordering} />
                <button
                    type='button'
                    aria-expanded={expanded}
                    aria-controls={bodyId}
                    onClick={onToggleExpanded}
                    className={cn('flex min-w-0 flex-1 items-center gap-sm rounded-sm text-left', FOCUS_RING)}
                >
                    <Glyph
                        className='size-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        aria-hidden
                    />
                    <span
                        className={cn(
                            'truncate font-label text-label-md',
                            category.enabled
                                ? 'text-light-on-surface dark:text-dark-on-surface'
                                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        )}
                        title={category.label}
                    >
                        {category.label}
                    </span>
                    <span
                        className='inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-light-surface px-xs font-mono text-mono-sm text-light-on-surface-variant dark:bg-dark-surface dark:text-dark-on-surface-variant'
                        title={countLabel}
                    >
                        {children.length}
                    </span>
                </button>
                <VisibilityToggle
                    label={category.label}
                    enabled={category.enabled}
                    busy={toggling}
                    onToggle={onToggle}
                />
                <button
                    type='button'
                    aria-expanded={expanded}
                    aria-controls={bodyId}
                    aria-label={`${expanded ? 'Collapse' : 'Expand'} ${category.label}`}
                    title={expanded ? `Collapse ${category.label}` : `Expand ${category.label}`}
                    onClick={onToggleExpanded}
                    className={cn(
                        'flex size-6 shrink-0 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface',
                        FOCUS_RING
                    )}
                >
                    <ChevronDown className={cn('size-4 transition-transform', expanded && 'rotate-180')} aria-hidden />
                </button>
            </div>

            {expanded && (
                <div id={bodyId} className='flex flex-col gap-xs p-sm'>
                    {children.length === 0 ? (
                        <p className='px-sm py-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            No links in this category yet.
                        </p>
                    ) : (
                        <ul aria-label={`${category.label} links`} className='flex flex-col gap-xs'>
                            {children.map((child, childIndex) => (
                                <ChildRow
                                    key={child.id}
                                    child={child}
                                    parentId={category.id}
                                    index={childIndex}
                                    count={children.length}
                                    reordering={reordering}
                                    toggling={toggling}
                                    drag={drag}
                                    onMove={(delta) => onMoveChild(childIndex, delta)}
                                    onToggle={() => onToggleChild(child)}
                                    onEdit={() => onEditChild(child)}
                                    onDelete={() => onDeleteChild(child)}
                                />
                            ))}
                        </ul>
                    )}
                    <div className='flex items-center justify-between gap-sm pt-xs'>
                        <button
                            type='button'
                            onClick={onAddLink}
                            aria-label={`Add link to ${category.label}`}
                            className={cn(
                                'inline-flex h-7 shrink-0 items-center gap-xs rounded-sm px-sm font-label text-label-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface',
                                FOCUS_RING
                            )}
                        >
                            <Plus className='size-3.5 text-light-primary dark:text-dark-primary-text' aria-hidden />
                            Add link
                        </button>
                        <RowActions
                            label={category.label}
                            first={index === 0}
                            last={index === count - 1}
                            busy={reordering}
                            onMoveUp={() => onMove(-1)}
                            onMoveDown={() => onMove(1)}
                            onEdit={onEdit}
                            onDelete={onDelete}
                        />
                    </div>
                </div>
            )}
        </li>
    );
}
