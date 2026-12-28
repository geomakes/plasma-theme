import { useEffect, useId, useState, type FormEvent } from 'react';
import { Folder as FolderIcon, House } from 'lucide-react';
import { Button, Dialog } from '@pterodactyl/sdk';
import { describeApiError } from '../core/api/request';
import { useT } from '../i18n';
import { flattenFolders, type ServerFolder } from './folderTree';

export interface MoveServerDialogProps {
    readonly open: boolean;
    readonly server: { readonly id: number; readonly name: string } | null;
    readonly folders: readonly ServerFolder[];
    /** The folder the server is in now, or null for the main list. */
    readonly currentFolderId: number | null;
    /** Where the dialog starts; defaults to the current folder. */
    readonly initialDestination: number | null;
    readonly onClose: () => void;
    /** Performs the move; a rejected promise is shown in the dialog. */
    readonly onConfirm: (destination: number | null) => Promise<void>;
}

/** Move a server to Home or any folder in the tree, with nesting shown by indentation. */
export function MoveServerDialog({
    open,
    server,
    folders,
    currentFolderId,
    initialDestination,
    onClose,
    onConfirm,
}: MoveServerDialogProps) {
    const { t } = useT('dashboard');
    const formId = useId();
    const [destination, setDestination] = useState<number | null>(null);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        setDestination(initialDestination);
        setError('');
    }, [open, initialDestination]);

    const close = () => {
        if (!saving) onClose();
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setSaving(true);
        setError('');
        try {
            await onConfirm(destination);
        } catch (cause) {
            setError(describeApiError(cause));
        } finally {
            setSaving(false);
        }
    };

    const choices = flattenFolders(folders);

    return (
        <Dialog
            open={open}
            onClose={close}
            title={server === null ? t('move_title_generic') : t('move_title', { name: server.name })}
            preventExternalClose={saving}
            hideCloseIcon={saving}
        >
            <form id={formId} onSubmit={(event) => void submit(event)} className='plasma-move-form'>
                <div className='plasma-move-list' role='group' aria-label={t('move_destination')}>
                    <button
                        type='button'
                        className='plasma-move-option'
                        aria-pressed={destination === null}
                        disabled={saving}
                        onClick={() => setDestination(null)}
                    >
                        <House className='size-4' aria-hidden />
                        <span className='plasma-move-name'>{t('ungrouped')}</span>
                        {currentFolderId === null && <span className='plasma-move-current'>{t('move_current')}</span>}
                    </button>
                    {choices.map(({ folder, depth }) => (
                        <button
                            key={folder.id}
                            type='button'
                            className='plasma-move-option'
                            style={{ paddingLeft: `${depth * 1.25 + 0.75}rem` }}
                            aria-pressed={destination === folder.id}
                            disabled={saving}
                            onClick={() => setDestination(folder.id)}
                        >
                            <FolderIcon className='size-4' style={{ color: folder.color }} aria-hidden />
                            <span className='plasma-move-name'>{folder.name}</span>
                            {currentFolderId === folder.id && (
                                <span className='plasma-move-current'>{t('move_current')}</span>
                            )}
                        </button>
                    ))}
                </div>
                {choices.length === 0 && <p className='plasma-field-help'>{t('move_no_folders')}</p>}
                {error !== '' && (
                    <p role='alert' className='plasma-form-error'>
                        {error}
                    </p>
                )}
            </form>
            <Dialog.Footer>
                <Button.Text type='button' onClick={close} disabled={saving}>
                    {t('cancel')}
                </Button.Text>
                <Button type='submit' form={formId} isLoading={saving} disabled={server === null}>
                    {t('move_submit')}
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
}
