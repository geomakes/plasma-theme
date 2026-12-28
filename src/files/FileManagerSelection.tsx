import { CornerLeftUp, FileCode } from 'lucide-react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { FileBrowserProvider, useFileBrowser } from './FileBrowserContext';
import { DANGER_BUTTON, ICON_BUTTON, PRIMARY_BUTTON, QUIET_BUTTON } from './filesStyles';
import { cn } from '../ui/cn';
import { Slot } from '../core/panelHost';

function SelectionContent({
    model,
    className,
}: {
    readonly model: ViewProps<'server.files.manager.selection'>['model'];
    readonly className?: string | undefined;
}) {
    const { t } = useT('files');
    const browser = useFileBrowser();
    if (browser === null) return null;

    const normalSelection = model.selection;
    const trashSelection = browser.trash.selection;
    const showNormal = !browser.trash.open && normalSelection.length > 0;
    const showTrash = browser.trash.open && trashSelection.length > 0;
    if (!showNormal && !showTrash) return null;

    const count = showTrash ? trashSelection.length : normalSelection.length;

    return (
        <div className={cn('pointer-events-none fixed inset-x-0 bottom-lg z-40 flex justify-center px-lg', className)}>
            <div
                role='toolbar'
                aria-label={t('selection_actions')}
                className='pointer-events-auto flex max-w-full flex-wrap items-center gap-sm rounded-md border border-light-outline bg-light-surface-container px-md py-sm shadow-lg dark:border-dark-outline dark:bg-dark-surface-container'
            >
                <span className='px-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                    {t('selection_count', { count })}
                </span>

                {showNormal && (
                    <>
                        <div className='flex min-w-0 items-center gap-sm'>
                            <Slot name='server.files.selectionActions' data={model.slot} />
                        </div>
                        {model.permissions.update && (
                            <>
                                <button
                                    type='button'
                                    className={QUIET_BUTTON}
                                    onClick={() => browser.requestMove(normalSelection)}
                                >
                                    <CornerLeftUp aria-hidden='true' className='size-4' />
                                    <span>{t('move_action')}</span>
                                </button>
                                <button
                                    type='button'
                                    className={QUIET_BUTTON}
                                    onClick={() => browser.requestChmod(normalSelection)}
                                >
                                    <FileCode aria-hidden='true' className='size-4' />
                                    <span>{t('chmod_action')}</span>
                                </button>
                            </>
                        )}
                        {model.permissions.archive && (
                            <button
                                type='button'
                                className={QUIET_BUTTON}
                                onClick={() =>
                                    void browser.runEntryAction(() => model.actions.archive(normalSelection))
                                }
                            >
                                <Icon name='deployed_code' className='text-title-md' />
                                <span>{t('archive')}</span>
                            </button>
                        )}
                        {model.permissions.delete && (
                            <button
                                type='button'
                                className={browser.trashEnabled ? QUIET_BUTTON : DANGER_BUTTON}
                                onClick={() => browser.requestDelete(normalSelection)}
                            >
                                <Icon
                                    name={browser.trashEnabled ? 'delete' : 'delete_sweep'}
                                    className='text-title-md'
                                />
                                <span>{browser.trashEnabled ? t('move_to_trash') : t('delete_permanently')}</span>
                            </button>
                        )}
                        <button
                            type='button'
                            aria-label={t('clear_selection')}
                            title={t('clear_selection')}
                            onClick={() => model.actions.select([])}
                            className={ICON_BUTTON}
                        >
                            <Icon name='close' className='text-body-md' />
                        </button>
                    </>
                )}

                {showTrash && (
                    <>
                        <button
                            type='button'
                            disabled={browser.trash.busy}
                            className={PRIMARY_BUTTON}
                            onClick={() => void browser.restore(trashSelection)}
                        >
                            <Icon name='restore' className='text-title-md' />
                            <span>{t('trash_restore_selected')}</span>
                        </button>
                        <button
                            type='button'
                            disabled={browser.trash.busy}
                            className={DANGER_BUTTON}
                            onClick={() => browser.requestTrashDelete(trashSelection)}
                        >
                            <Icon name='delete_sweep' className='text-title-md' />
                            <span>{t('delete_permanently')}</span>
                        </button>
                        <button
                            type='button'
                            aria-label={t('clear_selection')}
                            title={t('clear_selection')}
                            onClick={() => browser.setTrashSelection([])}
                            className={ICON_BUTTON}
                        >
                            <Icon name='close' className='text-body-md' />
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}

/**
 * `server.files.manager.selection`: the floating bulk-action bar. It shows the selection count,
 * the `server.files.selectionActions` slot, move, permissions, archive and the delete/move-to-trash
 * action; in the trash panel it restores or permanently deletes the selected items.
 */
export default function FileManagerSelection({ model, className }: ViewProps<'server.files.manager.selection'>) {
    const browser = useFileBrowser();

    if (browser === null) {
        return (
            <FileBrowserProvider model={model}>
                <SelectionContent model={model} className={className} />
            </FileBrowserProvider>
        );
    }

    return <SelectionContent model={model} className={className} />;
}
