import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../icons';

const LAYER_ID = 'plasma-notice-layer';

function layerElement(): HTMLElement | null {
    if (typeof document === 'undefined') return null;
    let layer = document.getElementById(LAYER_ID);
    if (layer === null) {
        layer = document.createElement('div');
        layer.id = LAYER_ID;
        layer.className = 'plasma-notice-layer';
        document.body.appendChild(layer);
    }

    return layer;
}

/**
 * The shared floating notice layer: fixed at the top centre of the viewport, above the page
 * content and below dialogs (z-35). Announcements, the RAM alert, the console notice and the
 * dashboard warnings portal here so they overlay the page instead of pushing it down; every notice
 * carries its own dismiss button. The layer ignores pointer events; each notice opts back in.
 */
export function NoticeLayer({ children }: { readonly children: ReactNode }) {
    const [host, setHost] = useState<HTMLElement | null>(null);

    useEffect(() => {
        setHost(layerElement());
    }, []);

    if (host === null) return null;

    return createPortal(children, host);
}

/** The X of a floating notice: 32px target, named for assistive tech. */
export function NoticeDismissButton({ onDismiss, label }: { readonly onDismiss: () => void; readonly label: string }) {
    return (
        <button
            type='button'
            aria-label={label}
            title={label}
            onClick={onDismiss}
            className='inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface dark:focus-visible:ring-dark-primary'
        >
            <Icon name='close' className='text-title-md' />
        </button>
    );
}
