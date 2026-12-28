import { useId, type DragEvent } from 'react';
import type { ServerListItem } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import type { ServerGroup as ServerGroupModel } from './dashboardGroups';
import type { ServerFolder } from './folderTree';
import { FolderMenu, type FolderMenuItem } from './FolderMenu';
import { Slot, View } from '../core/panelHost';

/*
 * One dashboard folder group (or the built-in Ungrouped group) in the Stitch folder design: a
 * collapsible header with chevron, folder icon, title, count and Hidden hint, a kebab menu for the
 * folder actions, and the server grid below. Nested subfolders render inside the parent body on a
 * guide line with their own collapsed-by-default disclosure. Ungrouped is a calm, static header
 * without a toggle or actions.
 */

const HEADER_ROW =
    'group plasma-folder-head relative flex items-center justify-between gap-md px-sm py-xs -mx-sm rounded-md transition-colors';
const FOLDER_HEADER_HOVER = 'hover:bg-light-surface-container/35 dark:hover:bg-dark-surface-container/35';
const TOGGLE =
    'plasma-folder-toggle folder-toggle flex-1 flex items-center gap-sm min-w-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded-sm py-xs';
const CHEVRON =
    'folder-chevron shrink-0 text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant transition-transform duration-state-change ease-state-change';
const FOLDER_ICON = 'folder-icon shrink-0 text-title-md';
const TITLE = 'font-title truncate text-light-on-surface dark:text-dark-on-surface';
const COUNT =
    'font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0';
const HINT =
    'folder-state-hint font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0';
const BODY = 'folder-body flex flex-col gap-lg';
const GRID = 'plasma-server-grid grid grid-cols-1 lg:grid-cols-2 gap-lg items-stretch';
const NESTED = 'pl-lg border-l border-light-outline/50 dark:border-dark-outline/50 flex flex-col gap-md';
const UNGROUPED_HINT =
    'hidden sm:inline font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate';

export interface ServerGroupProps {
    readonly group: ServerGroupModel;
    readonly paged: boolean;
    readonly draggable: boolean;
    readonly draggingUuid: string | null;
    readonly dropTarget: string | null;
    /** Whether a folder is expanded; the list owns the state so toggle-all and refetches agree. */
    readonly isFolderOpen: (folder: ServerFolder) => boolean;
    readonly onToggleFolder: (folder: ServerFolder) => void;
    readonly onStartServerDrag: (event: DragEvent<HTMLLIElement>, item: ServerListItem) => void;
    readonly onEndDrag: () => void;
    readonly onDragOverServer: (event: DragEvent<HTMLLIElement>, item: ServerListItem) => void;
    readonly onDropOnServer: (event: DragEvent<HTMLLIElement>, item: ServerListItem) => void;
    readonly onDragOverGroup: (event: DragEvent<HTMLElement>, group: ServerGroupModel) => void;
    readonly onDropOnGroup: (event: DragEvent<HTMLElement>, group: ServerGroupModel) => void;
    readonly onNewSubfolder: (folder: ServerFolder) => void;
    readonly onRenameFolder: (folder: ServerFolder) => void;
    readonly onDeleteFolder: (folder: ServerFolder) => void;
    /** Top-level groups use h2 headings; subfolders use h3. */
    readonly headingLevel?: 2 | 3;
}

/** One folder group (or the built-in Ungrouped group) and its Stitch card grid. */
export function ServerGroup({
    group,
    paged,
    draggable,
    draggingUuid,
    dropTarget,
    isFolderOpen,
    onToggleFolder,
    onStartServerDrag,
    onEndDrag,
    onDragOverServer,
    onDropOnServer,
    onDragOverGroup,
    onDropOnGroup,
    onNewSubfolder,
    onRenameFolder,
    onDeleteFolder,
    headingLevel = 2,
}: ServerGroupProps) {
    const { t } = useT('dashboard');
    const headingId = useId();
    const bodyId = useId();
    const folder = group.folder;
    const nested = headingLevel === 3;
    const open = folder === null || isFolderOpen(folder);
    const label = folder !== null ? (group.label ?? folder.name) : t('ungrouped');
    const count = group.servers.length;
    const countLabel =
        count === 1
            ? t(paged ? 'group_count_page_one' : 'group_count_one', { count })
            : t(paged ? 'group_count_page_many' : 'group_count_many', { count });
    const rowOver = dropTarget !== null && group.servers.some((item) => dropTarget === `row:${item.uuid}`);
    const over = dropTarget === `group:${group.key}` || rowOver;

    const menuItems: readonly FolderMenuItem[] =
        folder === null
            ? []
            : [
                  ...(nested
                      ? []
                      : [
                            {
                                key: 'new-subfolder',
                                icon: 'create_new_folder' as const,
                                label: t('folder_new_subfolder'),
                                onClick: () => onNewSubfolder(folder),
                            },
                        ]),
                  {
                      key: 'rename',
                      icon: 'edit' as const,
                      label: t('folder_rename'),
                      onClick: () => onRenameFolder(folder),
                  },
                  {
                      key: 'delete',
                      icon: 'delete' as const,
                      label: t('folder_delete'),
                      danger: true,
                      divided: true,
                      onClick: () => onDeleteFolder(folder),
                  },
              ];

    const heading =
        folder === null || !nested ? (
            <h2 id={headingId} className={`${TITLE} text-title-md font-semibold`}>
                {label}
            </h2>
        ) : (
            <h3 id={headingId} className={`${TITLE} text-body-md font-medium`}>
                {label}
            </h3>
        );

    const countNode = <span className={COUNT}>{countLabel}</span>;

    const rows = (
        <ul className={GRID}>
            {group.servers.map((item) => {
                const isDragging = draggingUuid === item.uuid;
                const rowIsOver = dropTarget === `row:${item.uuid}`;

                return (
                    <li
                        key={item.uuid}
                        className='plasma-server-row'
                        data-plasma-dragging={isDragging ? 'true' : undefined}
                        data-plasma-over={rowIsOver ? 'true' : undefined}
                        draggable={draggable}
                        onDragStart={(event) => onStartServerDrag(event, item)}
                        onDragEnd={onEndDrag}
                        onDragOver={(event) => onDragOverServer(event, item)}
                        onDrop={(event) => onDropOnServer(event, item)}
                    >
                        <Slot name='dashboard.serverRow.before' data={item.server} />
                        <View name='dashboard.serverCard' server={item.server} />
                        <Slot name='dashboard.serverRow.metrics.after' data={item.server} />
                        <Slot name='dashboard.serverRow.after' data={item.server} />
                    </li>
                );
            })}
        </ul>
    );

    // Stop at the owning group: nested sections sit inside their parent's drag/drop area.
    const sectionDragProps = {
        onDragOver: (event: DragEvent<HTMLElement>) => {
            event.stopPropagation();
            onDragOverGroup(event, group);
        },
        onDrop: (event: DragEvent<HTMLElement>) => {
            event.stopPropagation();
            onDropOnGroup(event, group);
        },
    };

    if (folder === null) {
        return (
            <section
                aria-labelledby={headingId}
                className='plasma-server-group flex flex-col gap-md rounded-lg'
                data-plasma-group={group.kind}
                data-plasma-over={over ? 'true' : undefined}
                {...sectionDragProps}
            >
                <div className={HEADER_ROW}>
                    <div className='flex flex-1 min-w-0 items-center gap-sm py-xs'>
                        <Icon
                            name='folder_open'
                            className='shrink-0 text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        />
                        {heading}
                        {countNode}
                        <span className={UNGROUPED_HINT}>· {t('ungrouped_hint')}</span>
                    </div>
                </div>
                {rows}
            </section>
        );
    }

    return (
        <section
            aria-labelledby={headingId}
            className='plasma-server-group flex flex-col gap-md rounded-lg'
            data-plasma-group={group.kind}
            data-plasma-folder-id={folder.id}
            data-plasma-over={over ? 'true' : undefined}
            {...sectionDragProps}
        >
            <div className={`${HEADER_ROW} ${FOLDER_HEADER_HOVER}`}>
                <button
                    type='button'
                    className={TOGGLE}
                    aria-expanded={open}
                    aria-controls={bodyId}
                    onClick={() => onToggleFolder(folder)}
                >
                    <Icon name='expand_more' className={open ? CHEVRON : `${CHEVRON} -rotate-90`} />
                    <span className='inline-flex shrink-0' style={{ color: folder.color }} data-plasma-folder-colour=''>
                        <Icon name={open ? 'folder_open' : 'folder'} className={FOLDER_ICON} />
                    </span>
                    {heading}
                    {countNode}
                    {!open && <span className={HINT}>· {t('folder_hidden')}</span>}
                </button>
                <FolderMenu label={t('folder_actions', { name: label })} items={menuItems} />
            </div>

            <div id={bodyId} hidden={!open} className={open ? BODY : `${BODY} hidden`}>
                {rows}
                {group.children.length > 0 && (
                    <div className={NESTED}>
                        {group.children.map((child) => (
                            <ServerGroup
                                key={child.key}
                                group={child}
                                paged={paged}
                                draggable={draggable}
                                draggingUuid={draggingUuid}
                                dropTarget={dropTarget}
                                isFolderOpen={isFolderOpen}
                                onToggleFolder={onToggleFolder}
                                onStartServerDrag={onStartServerDrag}
                                onEndDrag={onEndDrag}
                                onDragOverServer={onDragOverServer}
                                onDropOnServer={onDropOnServer}
                                onDragOverGroup={onDragOverGroup}
                                onDropOnGroup={onDropOnGroup}
                                onNewSubfolder={onNewSubfolder}
                                onRenameFolder={onRenameFolder}
                                onDeleteFolder={onDeleteFolder}
                                headingLevel={3}
                            />
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}
