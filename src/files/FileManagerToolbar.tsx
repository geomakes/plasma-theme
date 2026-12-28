import { Fragment, useRef, type KeyboardEvent } from 'react';
import { FilePlus2, FolderPlus } from 'lucide-react';
import { DropdownMenu } from '@pterodactyl/sdk';
import type { FileManagerModel, ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { FileBrowserProvider, useFileBrowser, type FileBrowserValue } from './FileBrowserContext';
import type { FileViewMode } from './fileBrowser';
import { ICON_BUTTON, PRIMARY_BUTTON, QUIET_BUTTON } from './filesStyles';
import { SelectionCheckbox } from './SelectionCheckbox';
import { cn } from '../ui/cn';
import { PanelLink, Slot } from '../core/panelHost';

const VIEW_MODES: readonly FileViewMode[] = ['list', 'grid'];
const TAB_ID = (mode: FileViewMode) => `plasma-files-tab-${mode}`;

const TAB_ACTIVE =
    'flex h-8 items-center gap-xs rounded-sm bg-light-primary dark:bg-dark-primary px-md font-label text-label-md text-light-on-primary dark:text-dark-on-primary transition-colors duration-state-change ease-state-change';
const TAB_IDLE =
    'flex h-8 items-center gap-xs rounded-sm px-md font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-on-surface dark:hover:text-dark-on-surface';

const NEW_BUTTON =
    'inline-flex h-9 shrink-0 items-center justify-center gap-xs rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container-high dark:bg-dark-surface-container-high px-md font-label text-label-md text-light-on-surface dark:text-dark-on-surface transition-colors duration-state-change ease-state-change hover:border-light-primary/50 dark:hover:border-dark-primary/50';

const SEARCH_INPUT =
    'h-10 w-full rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container pl-10 pr-10 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary';

function ViewTabs({ browser }: { readonly browser: FileBrowserValue }) {
    const { t } = useT('files');

    const move = (event: KeyboardEvent<HTMLButtonElement>, mode: FileViewMode) => {
        const index = VIEW_MODES.indexOf(mode);
        let next: FileViewMode | undefined;

        if (event.key === 'ArrowRight') next = VIEW_MODES[(index + 1) % VIEW_MODES.length];
        else if (event.key === 'ArrowLeft') next = VIEW_MODES[(index - 1 + VIEW_MODES.length) % VIEW_MODES.length];
        else if (event.key === 'Home') next = VIEW_MODES[0];
        else if (event.key === 'End') next = VIEW_MODES[VIEW_MODES.length - 1];
        if (next === undefined) return;

        event.preventDefault();
        browser.setView(next);
        document.getElementById(TAB_ID(next))?.focus();
    };

    return (
        <div
            role='tablist'
            aria-label={t('view_label')}
            className='inline-flex rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container p-0.5'
        >
            {VIEW_MODES.map((mode) => {
                const active = browser.view === mode;

                return (
                    <button
                        key={mode}
                        type='button'
                        role='tab'
                        id={TAB_ID(mode)}
                        aria-selected={active}
                        aria-controls='plasma-files-panel'
                        tabIndex={active ? 0 : -1}
                        onClick={() => browser.setView(mode)}
                        onKeyDown={(event) => move(event, mode)}
                        className={active ? TAB_ACTIVE : TAB_IDLE}
                    >
                        <Icon name={mode === 'list' ? 'format_list_bulleted' : 'grid_view'} className='text-body-md' />
                        <span>{t(mode === 'list' ? 'view_list' : 'view_grid')}</span>
                    </button>
                );
            })}
        </div>
    );
}

function Breadcrumbs({ model, browser }: { readonly model: FileManagerModel; readonly browser: FileBrowserValue }) {
    const { t } = useT('files');
    const selected = browser.entries.filter((entry) => model.selection.includes(entry.name)).length;
    const total = browser.entries.length;

    return (
        <nav
            aria-label={t('breadcrumb_label')}
            className='flex h-9 min-w-0 max-w-full items-center gap-sm rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface'
        >
            <SelectionCheckbox
                checked={total > 0 && selected === total}
                indeterminate={selected > 0 && selected < total}
                label={t('select_all')}
                onChange={(checked) => model.actions.select(checked ? browser.entries.map((entry) => entry.name) : [])}
            />
            <span className='text-light-on-surface-variant dark:text-dark-on-surface-variant' aria-hidden='true'>
                /
            </span>
            {model.breadcrumbs.map((crumb) => (
                <Fragment key={crumb.path}>
                    {crumb.destination !== null ? (
                        <PanelLink
                            destination={crumb.destination}
                            className='shrink-0 rounded-xs transition-colors duration-state-change ease-state-change hover:text-light-primary dark:hover:text-dark-primary-text'
                        >
                            {crumb.name}
                        </PanelLink>
                    ) : (
                        <span
                            aria-current='page'
                            className='shrink-0 font-medium text-light-on-surface dark:text-dark-on-surface'
                        >
                            {crumb.name}
                        </span>
                    )}
                    <span
                        className='text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        aria-hidden='true'
                    >
                        /
                    </span>
                </Fragment>
            ))}
        </nav>
    );
}

function TrashCrumbs({ browser }: { readonly browser: FileBrowserValue }) {
    const { t } = useT('files');
    const selected = browser.trashEntries.filter((file) => browser.trash.selection.includes(file.name)).length;
    const total = browser.trashEntries.length;

    return (
        <div className='flex h-9 min-w-0 items-center gap-sm rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface'>
            <SelectionCheckbox
                checked={total > 0 && selected === total}
                indeterminate={selected > 0 && selected < total}
                label={t('select_all')}
                onChange={(checked) =>
                    browser.setTrashSelection(checked ? browser.trashEntries.map((file) => file.name) : [])
                }
            />
            <span className='text-light-on-surface-variant dark:text-dark-on-surface-variant' aria-hidden='true'>
                /
            </span>
            <span className='font-medium text-light-on-surface dark:text-dark-on-surface'>{t('trash_title')}</span>
            <span className='text-light-on-surface-variant dark:text-dark-on-surface-variant' aria-hidden='true'>
                /
            </span>
        </div>
    );
}

function Uploads({ model }: { readonly model: FileManagerModel }) {
    const { t } = useT('files');

    if (model.uploads.length === 0) return null;

    return (
        <section
            aria-label={t('uploads_title')}
            className='flex flex-col gap-xs rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container/60 dark:bg-dark-surface-container/60 p-sm'
        >
            <div className='flex flex-wrap items-center justify-between gap-sm'>
                <span className='flex items-center gap-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                    <Icon name='cloud_upload' className='text-body-md text-light-primary dark:text-dark-primary-text' />
                    {t('uploads_title')}
                </span>
                <button
                    type='button'
                    onClick={model.actions.clearUploads}
                    className='rounded-sm px-xs font-label text-label-sm text-light-on-surface-variant underline-offset-2 transition-colors duration-state-change ease-state-change hover:text-light-on-surface hover:underline dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                >
                    {t('upload_cancel_all')}
                </button>
            </div>
            <ul className='m-0 flex list-none flex-col gap-xs p-0'>
                {model.uploads.map((upload) => {
                    const percent =
                        upload.total > 0 ? Math.min(100, Math.floor((upload.loaded / upload.total) * 100)) : 0;

                    return (
                        <li key={upload.id} className='flex items-center gap-sm'>
                            <span className='min-w-0 flex-1 truncate font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface'>
                                {upload.name}
                            </span>
                            <div
                                role='progressbar'
                                aria-label={t('upload_progress', { name: upload.name, percent })}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={percent}
                                className='h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high'
                            >
                                <div
                                    className='h-full rounded-full bg-light-primary transition-[width] duration-state-change ease-state-change dark:bg-dark-primary'
                                    style={{ width: `${percent}%` }}
                                />
                            </div>
                            <span
                                className='w-10 shrink-0 text-right font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                aria-hidden='true'
                            >
                                {percent}%
                            </span>
                            <button
                                type='button'
                                aria-label={t('upload_cancel', { name: upload.name })}
                                title={t('upload_cancel', { name: upload.name })}
                                onClick={() => model.actions.cancelUpload(upload.id)}
                                className={cn(ICON_BUTTON, 'h-7 w-7')}
                            >
                                <Icon name='close' className='text-body-md' />
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

function ToolbarContent({
    model,
    className,
}: {
    readonly model: FileManagerModel;
    readonly className?: string | undefined;
}) {
    const { t } = useT('files');
    const browser = useFileBrowser();
    const fileInput = useRef<HTMLInputElement>(null);
    if (browser === null) return null;

    const canUpload = model.permissions.create && model.permissions.update && !browser.trash.open;
    const canCreate = model.permissions.create && !browser.trash.open;
    const refreshing = browser.trash.open ? browser.trash.loading : model.refreshing;
    const refresh = () => {
        if (browser.trash.open) browser.reloadTrash();
        else void model.actions.refresh().catch(() => undefined);
    };

    return (
        <div className={cn('flex flex-col gap-md', className)}>
            <div className='flex flex-wrap items-center justify-between gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
                <div className='flex min-w-0 flex-wrap items-center gap-sm'>
                    {browser.trash.open ? (
                        <>
                            <button type='button' onClick={browser.closeTrash} className={QUIET_BUTTON}>
                                <Icon name='arrow_back' className='text-title-md' />
                                <span>{t('trash_back')}</span>
                            </button>
                            <TrashCrumbs browser={browser} />
                        </>
                    ) : (
                        <>
                            {browser.trashEnabled && (
                                <button type='button' onClick={browser.openTrash} className={QUIET_BUTTON}>
                                    <Icon name='delete' className='text-title-md' />
                                    <span>{t('trash_open')}</span>
                                </button>
                            )}
                            <Breadcrumbs model={model} browser={browser} />
                        </>
                    )}
                </div>

                <div className='flex flex-wrap items-center gap-sm'>
                    {!browser.trash.open && <ViewTabs browser={browser} />}
                    <button
                        type='button'
                        aria-label={t('refresh')}
                        title={t('refresh')}
                        disabled={refreshing}
                        onClick={refresh}
                        className={ICON_BUTTON}
                    >
                        <Icon name='refresh' className={cn('text-title-md', refreshing && 'plasma-file-spin')} />
                    </button>
                    {canCreate && (
                        <>
                            <DropdownMenu
                                triggerClassName={NEW_BUTTON}
                                triggerContent={
                                    <>
                                        <Icon name='add' className='text-title-md' />
                                        <span className='font-label text-label-md'>{t('new')}</span>
                                    </>
                                }
                            >
                                <DropdownMenu.Item icon={FilePlus2} destination={model.newFileDestination}>
                                    {t('new_file')}
                                </DropdownMenu.Item>
                                <DropdownMenu.Item icon={FolderPlus} onClick={browser.requestNewFolder}>
                                    {t('new_folder')}
                                </DropdownMenu.Item>
                            </DropdownMenu>
                        </>
                    )}
                    {canUpload && (
                        <>
                            <input
                                ref={fileInput}
                                type='file'
                                multiple
                                tabIndex={-1}
                                aria-label={t('upload_files')}
                                className='sr-only'
                                onChange={(event) => {
                                    const files = event.currentTarget.files;
                                    if (files !== null && files.length > 0) {
                                        void model.actions.upload([...files]).catch(() => undefined);
                                    }
                                    event.currentTarget.value = '';
                                }}
                            />
                            <button type='button' onClick={() => fileInput.current?.click()} className={PRIMARY_BUTTON}>
                                <Icon name='cloud_upload' className='text-title-md' />
                                <span>{t('upload')}</span>
                            </button>
                        </>
                    )}
                </div>
            </div>

            <div className='relative'>
                <Icon
                    name='search'
                    className='pointer-events-none absolute left-md top-1/2 -translate-y-1/2 text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant'
                />
                <input
                    type='search'
                    value={browser.query}
                    aria-label={t('search_label')}
                    placeholder={t('search_placeholder')}
                    onChange={(event) => browser.setQuery(event.currentTarget.value)}
                    className={cn(SEARCH_INPUT, 'plasma-files-search')}
                />
                {browser.query !== '' && (
                    <button
                        type='button'
                        aria-label={t('clear_search')}
                        title={t('clear_search')}
                        onClick={() => browser.setQuery('')}
                        className={cn(ICON_BUTTON, 'absolute right-1 top-1/2 -translate-y-1/2')}
                    >
                        <Icon name='close' className='text-body-md' />
                    </button>
                )}
            </div>

            <Uploads model={model} />

            <Slot name='server.files.toolbar' data={model.slot} />
        </div>
    );
}

/**
 * `server.files.manager.toolbar`: trash toggle or breadcrumbs with select-all, the list/grid
 * switcher, refresh, upload and the New menu, then search, upload progress and the
 * `server.files.toolbar` slot. Rendered by the manager inside its provider; mounted on its own
 * (tests, another theme) it brings its own provider so its controls still work.
 */
export default function FileManagerToolbar({ model, className }: ViewProps<'server.files.manager.toolbar'>) {
    const browser = useFileBrowser();

    if (browser === null) {
        return (
            <FileBrowserProvider model={model}>
                <ToolbarContent model={model} className={className} />
            </FileBrowserProvider>
        );
    }

    return <ToolbarContent model={model} className={className} />;
}
