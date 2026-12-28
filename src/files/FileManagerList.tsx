import type { ReactNode } from 'react';
import { Archive, Copy, CornerLeftUp, FileCode, FileDown, PackageOpen, Pencil, Trash2 } from 'lucide-react';
import { ContextDropdownMenu, DropdownMenu, bytesToString, toast } from '@pterodactyl/sdk';
import type { FileManagerEntry, FileManagerModel, FileManagerPermissions, ViewProps } from '@pterodactyl/sdk/theme';
import { useT, type Translate } from '../i18n';
import { Icon, type SymbolName } from '../icons';
import { apiErrorMessage } from './apiError';
import { FileBrowserProvider, useFileBrowser, type FileBrowserValue } from './FileBrowserContext';
import type { FileSort, FileSortKey } from './fileBrowser';
import { formatModified, sizeLabel } from './fileBrowser';
import { CARD, DANGER_BUTTON, ERROR_TEXT, ICON_BUTTON, KIND_ICON, KIND_TILE, QUIET_BUTTON } from './filesStyles';
import { SelectionCheckbox } from './SelectionCheckbox';
import type { TrashedFile } from './trashApi';
import { cn } from '../ui/cn';
import { PanelLink, Slot, View } from '../core/panelHost';

interface RowActionSet {
    readonly rename: boolean;
    readonly move: boolean;
    readonly chmod: boolean;
    readonly copy: boolean;
    readonly download: boolean;
    readonly archive: boolean;
    readonly extract: boolean;
    readonly remove: boolean;
}

function rowActionsFor(entry: FileManagerEntry, permissions: FileManagerPermissions): RowActionSet {
    const directory = entry.kind === 'directory';

    return {
        rename: permissions.update,
        move: permissions.update,
        chmod: permissions.update,
        copy: !directory && permissions.create,
        download: !directory,
        archive: !entry.extractable && permissions.archive,
        extract: entry.extractable && permissions.create && permissions.update,
        remove: permissions.delete,
    };
}

const ROW =
    'flex items-center gap-md px-lg py-sm transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high/50 dark:hover:bg-dark-surface-container-high/50';

function SortHeader({
    label,
    column,
    sort,
    onSort,
    className,
    t,
}: {
    readonly label: string;
    readonly column: FileSortKey;
    readonly sort: FileSort;
    readonly onSort: (key: FileSortKey) => void;
    readonly className: string;
    readonly t: Translate;
}) {
    const active = sort.key === column;
    const direction = sort.direction === 'asc' ? t('sort_ascending') : t('sort_descending');
    const ariaLabel = active ? t('sort_active', { column: label, direction }) : t('sort_by', { column: label });

    return (
        <div className={className}>
            <button
                type='button'
                onClick={() => onSort(column)}
                aria-label={ariaLabel}
                className={cn(
                    'inline-flex max-w-full items-center gap-xs rounded-xs font-label text-label-sm uppercase tracking-wider transition-colors duration-state-change ease-state-change hover:text-light-on-surface dark:hover:text-dark-on-surface',
                    active && 'text-light-on-surface dark:text-dark-on-surface'
                )}
            >
                <span className='truncate'>{label}</span>
                {active && (
                    <Icon
                        name={sort.direction === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                        className='text-label-sm'
                    />
                )}
            </button>
        </div>
    );
}

function ListHeader({
    sort,
    onSort,
    sectionLabel,
}: {
    readonly sort: FileSort;
    readonly onSort: (key: FileSortKey) => void;
    readonly sectionLabel: string;
}) {
    const { t } = useT('files');

    return (
        <div
            aria-label={sectionLabel}
            className='flex items-center gap-md border-b border-light-outline bg-light-surface-container-high/50 px-lg py-sm font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container-high/50 dark:text-dark-on-surface-variant'
        >
            <span className='w-4 shrink-0' aria-hidden='true' />
            <div className='flex min-w-0 flex-1 items-center gap-md'>
                <SortHeader
                    className='min-w-0 flex-1'
                    label={t('column_name')}
                    column='name'
                    sort={sort}
                    onSort={onSort}
                    t={t}
                />
                <SortHeader
                    className='hidden w-[16%] shrink-0 sm:block'
                    label={t('column_size')}
                    column='size'
                    sort={sort}
                    onSort={onSort}
                    t={t}
                />
                <SortHeader
                    className='hidden w-[25%] shrink-0 md:block'
                    label={t('column_modified')}
                    column='modified'
                    sort={sort}
                    onSort={onSort}
                    t={t}
                />
            </div>
            <div className='w-20 shrink-0 text-right'>{t('column_actions')}</div>
        </div>
    );
}

function Notice({
    icon,
    title,
    description,
    action,
}: {
    readonly icon: SymbolName;
    readonly title: string;
    readonly description?: string;
    readonly action?: ReactNode;
}) {
    return (
        <div className='flex flex-col items-center justify-center gap-sm rounded-lg border border-dashed border-light-outline bg-light-surface-container/50 px-lg py-2xl text-center dark:border-dark-outline dark:bg-dark-surface-container/50'>
            <span className='flex h-11 w-11 items-center justify-center rounded bg-light-primary/15 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary-text'>
                <Icon name={icon} className='text-headline-md' />
            </span>
            <h3 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>{title}</h3>
            {description !== undefined && (
                <p className='max-w-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {description}
                </p>
            )}
            {action}
        </div>
    );
}

function LoadingRows({ label }: { readonly label: string }) {
    return (
        <div role='status' aria-busy='true' aria-label={label} className='flex flex-col gap-md p-lg'>
            {[0, 1, 2, 3].map((row) => (
                <div key={row} className='flex items-center gap-md'>
                    <span className='plasma-skeleton h-4 w-4 shrink-0 rounded-sm' />
                    <span className='plasma-skeleton h-4 flex-1 rounded-sm' />
                    <span className='plasma-skeleton hidden h-4 w-16 rounded-sm sm:block' />
                    <span className='plasma-skeleton hidden h-4 w-24 rounded-sm md:block' />
                </div>
            ))}
        </div>
    );
}

function RowMenuItems({
    model,
    browser,
    entry,
}: {
    readonly model: FileManagerModel;
    readonly browser: FileBrowserValue;
    readonly entry: FileManagerEntry;
}) {
    const { t } = useT('files');
    const actions = rowActionsFor(entry, model.permissions);

    return (
        <>
            {actions.rename && (
                <DropdownMenu.Item icon={Pencil} onClick={() => browser.requestRename(entry.name, entry.kind)}>
                    {t('rename_action')}
                </DropdownMenu.Item>
            )}
            {actions.move && (
                <DropdownMenu.Item icon={CornerLeftUp} onClick={() => browser.requestMove([entry.name])}>
                    {t('move_action')}
                </DropdownMenu.Item>
            )}
            {actions.chmod && (
                <DropdownMenu.Item icon={FileCode} onClick={() => browser.requestChmod([entry.name])}>
                    {t('chmod_action')}
                </DropdownMenu.Item>
            )}
            {actions.copy && (
                <DropdownMenu.Item
                    icon={Copy}
                    onClick={() => void browser.runEntryAction(() => model.actions.copy(entry.name))}
                >
                    {t('copy')}
                </DropdownMenu.Item>
            )}
            {actions.download && (
                <DropdownMenu.Item
                    icon={FileDown}
                    onClick={() => {
                        void model.actions.download(entry.name).catch((cause: unknown) => {
                            toast.error(apiErrorMessage(cause, t('download_failed'), t('permission_denied')));
                        });
                    }}
                >
                    {t('download')}
                </DropdownMenu.Item>
            )}
            {actions.extract && (
                <DropdownMenu.Item
                    icon={PackageOpen}
                    onClick={() => void browser.runEntryAction(() => model.actions.extract(entry.name))}
                >
                    {t('extract')}
                </DropdownMenu.Item>
            )}
            {actions.archive && (
                <DropdownMenu.Item
                    icon={Archive}
                    onClick={() => void browser.runEntryAction(() => model.actions.archive([entry.name]))}
                >
                    {t('archive')}
                </DropdownMenu.Item>
            )}
            {actions.remove && (
                <DropdownMenu.Item icon={Trash2} danger onClick={() => browser.requestDelete([entry.name])}>
                    {browser.trashEnabled ? t('move_to_trash') : t('delete')}
                </DropdownMenu.Item>
            )}
            <Slot name='server.files.rowActions' data={{ ...model.slot, file: entry.file }} />
        </>
    );
}

function RowMenu({
    model,
    browser,
    entry,
    triggerClassName,
}: {
    readonly model: FileManagerModel;
    readonly browser: FileBrowserValue;
    readonly entry: FileManagerEntry;
    readonly triggerClassName?: string;
}) {
    const { t } = useT('files');

    return (
        <DropdownMenu
            triggerClassName={cn(ICON_BUTTON, triggerClassName)}
            triggerContent={
                <>
                    <Icon name='more_horiz' className='text-body-md' />
                    <span className='sr-only'>{t('actions_for', { name: entry.name })}</span>
                </>
            }
        >
            <RowMenuItems model={model} browser={browser} entry={entry} />
        </DropdownMenu>
    );
}

function ListRow({
    model,
    browser,
    entry,
}: {
    readonly model: FileManagerModel;
    readonly browser: FileBrowserValue;
    readonly entry: FileManagerEntry;
}) {
    const { t } = useT('files');
    const selected = model.selection.includes(entry.name);
    const details = <View name='server.files.details' file={entry.file} />;

    return (
        <li>
            <ContextDropdownMenu
                className={ROW}
                menuClassName='w-64'
                items={<RowMenuItems model={model} browser={browser} entry={entry} />}
            >
                <SelectionCheckbox
                    label={t('select_file', { name: entry.name })}
                    checked={selected}
                    onChange={(checked) =>
                        model.actions.select(
                            checked
                                ? [...model.selection.filter((name) => name !== entry.name), entry.name]
                                : model.selection.filter((name) => name !== entry.name)
                        )
                    }
                />
                {entry.destination !== null ? (
                    <PanelLink
                        destination={entry.destination}
                        className='group flex min-w-0 flex-1 items-center rounded-sm'
                    >
                        {details}
                    </PanelLink>
                ) : (
                    <div className='flex min-w-0 flex-1 items-center'>{details}</div>
                )}
                <div className='flex w-20 shrink-0 items-center justify-end'>
                    <RowMenu model={model} browser={browser} entry={entry} />
                </div>
            </ContextDropdownMenu>
        </li>
    );
}

function GridCard({
    model,
    browser,
    entry,
}: {
    readonly model: FileManagerModel;
    readonly browser: FileBrowserValue;
    readonly entry: FileManagerEntry;
}) {
    const { locale } = useT('files');
    const date = formatModified(entry.modifiedAt, locale);
    const cardClass =
        'flex h-full w-full flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-md text-left transition-colors duration-state-change ease-state-change hover:border-light-primary/50 dark:border-dark-outline dark:bg-dark-surface-container dark:hover:border-dark-primary/50';

    const body = (
        <>
            <div className='flex w-full items-center justify-between gap-sm'>
                <div
                    className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded', KIND_TILE[entry.kind])}
                >
                    <Icon name={KIND_ICON[entry.kind]} className='text-headline-md' />
                </div>
                <span
                    className={cn(
                        'truncate pr-7 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    )}
                >
                    {sizeLabel(entry.kind, entry.size, bytesToString)}
                </span>
            </div>
            <div className='min-w-0 w-full'>
                <div className='truncate font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface'>
                    {entry.name}
                </div>
                <div
                    className='truncate font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    title={date.full}
                >
                    {date.short}
                </div>
            </div>
        </>
    );

    return (
        <li className='relative min-w-0'>
            <ContextDropdownMenu
                className='h-full'
                menuClassName='w-64'
                items={<RowMenuItems model={model} browser={browser} entry={entry} />}
            >
                {entry.destination !== null ? (
                    <PanelLink destination={entry.destination} className={cardClass}>
                        {body}
                    </PanelLink>
                ) : (
                    <div className={cardClass}>{body}</div>
                )}
                <div className='absolute right-1 top-1'>
                    <RowMenu model={model} browser={browser} entry={entry} triggerClassName='h-7 w-7' />
                </div>
            </ContextDropdownMenu>
        </li>
    );
}

function TrashRow({ browser, file }: { readonly browser: FileBrowserValue; readonly file: TrashedFile }) {
    const { t } = useT('files');
    const selected = browser.trash.selection.includes(file.name);
    const busy = browser.trash.busy;

    return (
        <li className={ROW}>
            <SelectionCheckbox
                label={t('select_file', { name: file.name })}
                checked={selected}
                disabled={busy}
                onChange={(checked) =>
                    browser.setTrashSelection(
                        checked
                            ? [...browser.trash.selection.filter((name) => name !== file.name), file.name]
                            : browser.trash.selection.filter((name) => name !== file.name)
                    )
                }
            />
            <div className='flex min-w-0 flex-1 items-center'>
                <View name='server.files.details' file={file.file} />
            </div>
            <div className='flex w-20 shrink-0 items-center justify-end gap-xs'>
                <button
                    type='button'
                    disabled={busy}
                    aria-label={t('trash_restore_named', { name: file.name })}
                    title={t('trash_restore')}
                    onClick={() => void browser.restore([file.name])}
                    className={cn(ICON_BUTTON, 'text-light-primary dark:text-dark-primary-text')}
                >
                    <Icon name='restore' className='text-title-md' />
                </button>
                <DropdownMenu
                    triggerClassName={ICON_BUTTON}
                    triggerContent={
                        <>
                            <Icon name='more_horiz' className='text-body-md' />
                            <span className='sr-only'>{t('actions_for', { name: file.name })}</span>
                        </>
                    }
                >
                    <DropdownMenu.Item icon={Trash2} danger onClick={() => browser.requestTrashDelete([file.name])}>
                        {t('trash_delete')}
                    </DropdownMenu.Item>
                </DropdownMenu>
            </div>
        </li>
    );
}

function TrashList({ browser }: { readonly browser: FileBrowserValue }) {
    const { t } = useT('files');
    const { trash } = browser;
    const hours = trash.autoDeleteHours;
    const wholeDays = hours >= 24 && hours % 24 === 0;
    const retention = wholeDays
        ? t('trash_description_days', { days: hours / 24 })
        : t('trash_description_hours', { hours });

    const content = (): ReactNode => {
        if (trash.error !== null) {
            return (
                <div className={cn(CARD, 'flex flex-col items-center gap-md px-lg py-2xl text-center')}>
                    <span className='flex h-11 w-11 items-center justify-center rounded bg-light-error/15 text-light-error dark:bg-dark-error/15 dark:text-dark-primary-text'>
                        <Icon name='warning' className='text-headline-md' />
                    </span>
                    <div className='flex flex-col gap-xs'>
                        <h3 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                            {t('trash_load_failed')}
                        </h3>
                        <p role='alert' className={ERROR_TEXT}>
                            {trash.error}
                        </p>
                    </div>
                    <button type='button' onClick={browser.reloadTrash} className={QUIET_BUTTON}>
                        <Icon name='refresh' className='text-title-md' />
                        <span>{t('retry')}</span>
                    </button>
                </div>
            );
        }

        if (trash.loading && trash.all.length === 0) {
            return (
                <div className={CARD}>
                    <LoadingRows label={t('loading')} />
                </div>
            );
        }

        if (trash.all.length === 0) {
            return <Notice icon='delete' title={t('trash_empty_title')} description={t('trash_empty_description')} />;
        }

        if (browser.trashEntries.length === 0) {
            return (
                <Notice
                    icon='search'
                    title={t('search_empty_title')}
                    description={t('search_empty_description', { query: browser.query.trim() })}
                    action={
                        <button type='button' onClick={() => browser.setQuery('')} className={QUIET_BUTTON}>
                            {t('clear_search')}
                        </button>
                    }
                />
            );
        }

        return (
            <div className={cn(CARD, 'overflow-hidden')} aria-busy={trash.loading || trash.busy}>
                <ListHeader sort={browser.sort} onSort={browser.toggleSort} sectionLabel={t('trash_title')} />
                <ul className='m-0 list-none divide-y divide-light-outline/60 p-0 dark:divide-dark-outline/60'>
                    {browser.trashEntries.map((file) => (
                        <TrashRow key={file.name} browser={browser} file={file} />
                    ))}
                </ul>
            </div>
        );
    };

    return (
        <div className='flex flex-col gap-md'>
            <div className={cn(CARD, 'flex flex-wrap items-center justify-between gap-md p-md')}>
                <div className='flex min-w-0 items-start gap-sm'>
                    <Icon
                        name='delete'
                        className='mt-0.5 text-title-md text-light-primary dark:text-dark-primary-text'
                    />
                    <div className='min-w-0'>
                        <h2 className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                            {t('trash_title')}
                        </h2>
                        <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {retention}
                        </p>
                    </div>
                </div>
                <button
                    type='button'
                    className={DANGER_BUTTON}
                    disabled={trash.all.length === 0 || trash.loading || trash.busy}
                    onClick={browser.requestEmptyTrash}
                >
                    <Icon name='delete_sweep' className='text-title-md' />
                    <span>{t('trash_empty_action')}</span>
                </button>
            </div>
            {content()}
        </div>
    );
}

function FolderList({ model, browser }: { readonly model: FileManagerModel; readonly browser: FileBrowserValue }) {
    const { t } = useT('files');

    if (model.loading) {
        return (
            <div className={CARD}>
                <LoadingRows label={t('loading')} />
            </div>
        );
    }

    if (model.entries.length === 0) {
        return (
            <Notice
                icon='folder_open'
                title={t('empty_title')}
                description={model.permissions.create ? t('empty_description_create') : t('empty_description')}
            />
        );
    }

    if (browser.entries.length === 0) {
        return (
            <Notice
                icon='search'
                title={t('search_empty_title')}
                description={t('search_empty_description', { query: browser.query.trim() })}
                action={
                    <button type='button' onClick={() => browser.setQuery('')} className={QUIET_BUTTON}>
                        {t('clear_search')}
                    </button>
                }
            />
        );
    }

    return (
        <div className='flex flex-col gap-md'>
            {model.truncated && (
                <div
                    role='status'
                    className='rounded-sm border border-light-warning/30 bg-light-warning/10 p-md font-body text-body-sm text-light-on-surface dark:border-dark-warning/30 dark:bg-dark-warning/10 dark:text-dark-on-surface'
                >
                    {t('truncated_notice')}
                </div>
            )}
            {browser.view === 'grid' ? (
                <ul
                    aria-label={t('list_label')}
                    className='m-0 grid list-none grid-cols-2 gap-md p-0 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
                >
                    {browser.entries.map((entry) => (
                        <GridCard key={`${entry.kind}:${entry.name}`} model={model} browser={browser} entry={entry} />
                    ))}
                </ul>
            ) : (
                <div className={cn(CARD, 'overflow-hidden')} aria-busy={model.refreshing}>
                    <ListHeader sort={browser.sort} onSort={browser.toggleSort} sectionLabel={t('list_label')} />
                    <ul className='m-0 list-none divide-y divide-light-outline/60 p-0 dark:divide-dark-outline/60'>
                        {browser.entries.map((entry) => (
                            <ListRow
                                key={`${entry.kind}:${entry.name}`}
                                model={model}
                                browser={browser}
                                entry={entry}
                            />
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

function ListContent({
    model,
    className,
}: {
    readonly model: FileManagerModel;
    readonly className?: string | undefined;
}) {
    const browser = useFileBrowser();
    if (browser === null) return null;

    if (browser.trash.open) {
        return (
            <div id='plasma-files-panel' className={cn('min-w-0', className)}>
                <TrashList browser={browser} />
            </div>
        );
    }

    return (
        <div
            id='plasma-files-panel'
            role='tabpanel'
            aria-labelledby={`plasma-files-tab-${browser.view}`}
            className={cn('min-w-0', className)}
        >
            <FolderList model={model} browser={browser} />
        </div>
    );
}

/**
 * `server.files.manager.list`: the list/grid of the current folder or the trash panel, with an
 * empty state for an empty folder, no search matches or an empty trash, and a skeleton before the
 * first listing arrives.
 */
export default function FileManagerList({ model, className }: ViewProps<'server.files.manager.list'>) {
    const browser = useFileBrowser();

    if (browser === null) {
        return (
            <FileBrowserProvider model={model}>
                <ListContent model={model} className={className} />
            </FileBrowserProvider>
        );
    }

    return <ListContent model={model} className={className} />;
}
