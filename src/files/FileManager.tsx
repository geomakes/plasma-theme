import { useRef, useState, type DragEvent } from 'react';
import type { FileManagerModel, ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { FileBrowserProvider } from './FileBrowserContext';
import { cn } from '../ui/cn';
import { View } from '../core/panelHost';

function carriesFiles(event: DragEvent<HTMLDivElement>): boolean {
    return Array.from(event.dataTransfer.types).includes('Files');
}

function FileManagerContent({
    model,
    className,
}: {
    readonly model: FileManagerModel;
    readonly className?: string | undefined;
}) {
    const { t } = useT('files');
    const [dragging, setDragging] = useState(false);
    const depth = useRef(0);
    const canUpload = model.permissions.create && model.permissions.update;

    const enter = (event: DragEvent<HTMLDivElement>) => {
        if (!canUpload || !carriesFiles(event)) return;
        event.preventDefault();
        depth.current += 1;
        setDragging(true);
    };
    const over = (event: DragEvent<HTMLDivElement>) => {
        if (!canUpload || !carriesFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
    };
    const leave = (event: DragEvent<HTMLDivElement>) => {
        if (!canUpload || !carriesFiles(event)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setDragging(false);
    };
    const drop = (event: DragEvent<HTMLDivElement>) => {
        if (!canUpload || !carriesFiles(event)) return;
        event.preventDefault();
        depth.current = 0;
        setDragging(false);
        // The dataTransfer is read inside the handler, before the browser clears it.
        void model.actions.upload(event.dataTransfer).catch(() => undefined);
    };

    return (
        <div
            className={cn('relative flex min-w-0 flex-col gap-md', className)}
            data-plasma-files=''
            onDragEnter={enter}
            onDragOver={over}
            onDragLeave={leave}
            onDrop={drop}
        >
            <View name='server.files.manager.toolbar' model={model} />
            <View name='server.files.manager.list' model={model} />
            <View name='server.files.manager.selection' model={model} />
            {dragging && (
                <div
                    role='status'
                    className='pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-light-surface/80 p-lg backdrop-blur-sm dark:bg-dark-surface/80'
                >
                    <div className='flex items-center gap-md rounded-lg border-2 border-dashed border-light-primary bg-light-surface-container p-xl dark:border-dark-primary dark:bg-dark-surface-container'>
                        <Icon
                            name='cloud_upload'
                            className='text-headline-lg text-light-primary dark:text-dark-primary-text'
                        />
                        <p className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                            {t('upload_drop')}
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}

/**
 * `server.files.manager`: the Stitch file browser. It provides the browser state (view, search,
 * sort, trash panel, dialogs) and composes the toolbar, the list/grid/trash and the selection bar
 * views; each of those views also brings its own provider when mounted on its own.
 */
export default function FileManager({ model, className }: ViewProps<'server.files.manager'>) {
    return (
        <FileBrowserProvider model={model}>
            <FileManagerContent model={model} className={className} />
        </FileBrowserProvider>
    );
}
