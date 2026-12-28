import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import type { ServerConflict } from '@pterodactyl/sdk/theme';
import { readSideConsole, useProviderConfig } from '../core/config';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { serverConflictOf } from '../overview/serverState';
import {
    SIDE_CONSOLE_MAX_WIDTH,
    SIDE_CONSOLE_MIN_WIDTH,
    clampSideConsoleWidth,
    isConsoleRoute,
    readSideConsoleOpen,
    readStoredSideConsoleWidth,
    storeSideConsoleOpen,
    storeSideConsoleWidth,
} from './sideConsoleWidth';
import { View, usePanelHost, usePanelLocation } from '../core/panelHost';

const CONFLICT_KEY: Record<ServerConflict, string> = {
    installing: 'side_conflict_installing',
    suspended: 'side_conflict_suspended',
    maintenance: 'side_conflict_maintenance',
    transferring: 'side_conflict_transferring',
    'restoring-backup': 'side_conflict_restoring',
};

const CONFLICT_CLASS: Record<ServerConflict, string> = {
    installing:
        'border-light-warning/40 bg-light-warning/10 text-light-warning dark:border-dark-warning/40 dark:bg-dark-warning/10 dark:text-dark-warning',
    suspended:
        'border-light-error/40 bg-light-error/10 text-light-error dark:border-dark-error/40 dark:bg-dark-error/10 dark:text-dark-error',
    maintenance:
        'border-light-warning/40 bg-light-warning/10 text-light-warning dark:border-dark-warning/40 dark:bg-dark-warning/10 dark:text-dark-warning',
    transferring:
        'border-light-secondary/40 bg-light-secondary/10 text-light-secondary dark:border-dark-secondary/40 dark:bg-dark-secondary/10 dark:text-dark-secondary',
    'restoring-backup':
        'border-light-secondary/40 bg-light-secondary/10 text-light-secondary dark:border-dark-secondary/40 dark:bg-dark-secondary/10 dark:text-dark-secondary',
};

/**
 * The persistent side console, mounted as a server frame section so it renders inside the server
 * runtime its terminal view needs. It opens as a fixed drawer on the configured edge (or
 * left/right), remembers open state in the `plasma_side_console_open` cookie, resizes between 280
 * and 720 px (pointer drag or arrow/Home/End keys) and renders the same `server.terminal` view as
 * the console page, so both share the engine's one websocket.
 */
export default function SideConsole({ data }: { readonly data: Server }) {
    const { t } = useT('console');
    const config = useProviderConfig();
    const settings = readSideConsole(config);
    const host = usePanelHost();
    const drawerId = useId();
    const { pathname } = usePanelLocation();
    // null until this visitor chooses: the administrator's setting applies, also when it changes.
    const [chosenOpen, setOpen] = useState(() => (host === null ? readSideConsoleOpen() : null));
    const [chosenWidth, setWidth] = useState(() => (host === null ? readStoredSideConsoleWidth() : null));
    const open = chosenOpen ?? settings.defaultOpen;
    const width = chosenWidth ?? settings.width;
    const widthRef = useRef(width);
    const cleanupResize = useRef<(() => void) | null>(null);

    useEffect(() => {
        widthRef.current = width;
    }, [width]);

    useEffect(
        () => () => {
            cleanupResize.current?.();
        },
        []
    );

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (event: globalThis.KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                storeSideConsoleOpen(false);
            }
        };
        document.addEventListener('keydown', onKey);

        return () => document.removeEventListener('keydown', onKey);
    }, [open]);

    const hiddenHere = settings.hideOnConsole && isConsoleRoute(pathname, data.attributes.identifier);
    if (!settings.enabled || hiddenHere) return null;

    const label = settings.label;
    const conflict = serverConflictOf(data);
    const toggle = () => {
        const next = !open;
        setOpen(next);
        storeSideConsoleOpen(next);
    };
    const applyWidth = (next: number, persist: boolean) => {
        const clamped = clampSideConsoleWidth(next, settings.width);
        widthRef.current = clamped;
        setWidth(clamped);
        if (persist) storeSideConsoleWidth(clamped);
    };
    const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        const startX = event.clientX;
        const startWidth = widthRef.current;
        const direction = settings.position === 'right' ? -1 : 1;
        const onMove = (move: globalThis.PointerEvent) => {
            applyWidth(startWidth + (move.clientX - startX) * direction, false);
        };
        const onEnd = () => {
            cleanup();
            storeSideConsoleWidth(widthRef.current);
        };
        const cleanup = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onEnd);
            window.removeEventListener('pointercancel', onEnd);
            cleanupResize.current = null;
        };
        cleanupResize.current = cleanup;
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onEnd);
        window.addEventListener('pointercancel', onEnd);
    };
    const onResizeKey = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Home') {
            event.preventDefault();
            applyWidth(SIDE_CONSOLE_MIN_WIDTH, true);
            return;
        }
        if (event.key === 'End') {
            event.preventDefault();
            applyWidth(SIDE_CONSOLE_MAX_WIDTH, true);
            return;
        }
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const grows = (event.key === 'ArrowLeft') === (settings.position === 'right');
        applyWidth(widthRef.current + (grows ? 16 : -16), true);
    };

    const openLabel = t('side_console_open', { label });
    const closeLabel = t('side_console_close', { label });

    return createPortal(
        <div
            className='plasma-side-console'
            data-plasma-edge={settings.position}
            data-plasma-open={open ? 'true' : 'false'}
        >
            <button
                type='button'
                className='plasma-side-console-tab'
                aria-controls={drawerId}
                aria-expanded={open}
                aria-label={open ? closeLabel : openLabel}
                title={open ? closeLabel : openLabel}
                onClick={toggle}
            >
                <Icon name='terminal' className='text-body-md' />
                <span>{label}</span>
            </button>
            <aside
                id={drawerId}
                className='plasma-side-console-drawer'
                aria-label={label}
                aria-hidden={!open}
                inert={!open}
                style={{ width: `${width}px` }}
            >
                <div
                    className='plasma-side-console-resizer'
                    role='separator'
                    aria-orientation='vertical'
                    aria-label={t('side_console_resize', { label })}
                    aria-valuemin={SIDE_CONSOLE_MIN_WIDTH}
                    aria-valuemax={SIDE_CONSOLE_MAX_WIDTH}
                    aria-valuenow={width}
                    tabIndex={0}
                    onPointerDown={startResize}
                    onKeyDown={onResizeKey}
                />
                <header className='plasma-side-console-head'>
                    <div className='plasma-side-console-title'>
                        <Icon name='terminal' className='text-body-md' />
                        <span>{label}</span>
                    </div>
                    <button
                        type='button'
                        className='plasma-side-console-close'
                        aria-label={closeLabel}
                        title={closeLabel}
                        onClick={toggle}
                    >
                        <Icon name='close' className='text-body-md' />
                    </button>
                </header>
                <div className='plasma-side-console-body'>
                    {conflict !== null ? (
                        <div
                            role='alert'
                            className={`flex items-start gap-sm rounded-sm border px-md py-sm font-body text-body-sm ${CONFLICT_CLASS[conflict]}`}
                        >
                            <Icon name='warning' className='mt-0.5 shrink-0 text-title-md' />
                            <span>{t(CONFLICT_KEY[conflict])}</span>
                        </div>
                    ) : (
                        <View name='server.terminal' className='plasma-side-console-terminal' />
                    )}
                </div>
            </aside>
        </div>,
        (host?.window ?? window).document.body
    );
}
