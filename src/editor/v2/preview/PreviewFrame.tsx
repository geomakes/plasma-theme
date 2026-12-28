import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Viewport } from '../types';

/** The window width each viewport stands for, in CSS pixels. */
export const VIEWPORT_WIDTH: Record<Viewport, number> = { desktop: 1280, tablet: 820, mobile: 390 };

const BLANK_DOCUMENT = '<!doctype html><html><head></head><body></body></html>';

/** Copies the page's stylesheets, so the frame has the theme, the panel and the fonts. */
function copyStyles(source: Document, target: Document): void {
    const nodes = [...source.head.querySelectorAll<HTMLElement>('link[rel="stylesheet"], style')];
    target.head.replaceChildren(
        ...nodes.map((node) => {
            const copy = target.importNode(node, true);
            // The attribute may be relative, and the frame has no address of its own.
            if (node instanceof HTMLLinkElement) copy.setAttribute('href', node.href);

            return copy;
        })
    );
}

/** Mirrors `<html>`, where the theme's settings live as attributes and custom properties. */
function mirrorRoot(source: HTMLElement, target: HTMLElement, scheme: 'dark' | 'light'): void {
    for (const { name } of Array.from(target.attributes)) if (!source.hasAttribute(name)) target.removeAttribute(name);
    for (const { name, value } of Array.from(source.attributes)) target.setAttribute(name, value);
    target.classList.remove('dark', 'light');
    target.classList.add(scheme);
    target.style.colorScheme = scheme;
}

/** An inert page does not scroll its inner panes, so the wheel is handed to the page's own scroller. */
function scrollPage(event: WheelEvent): void {
    const main = (event.currentTarget as Window).document.querySelector('main');
    if (main !== null && main.scrollHeight > main.clientHeight) main.scrollTop += event.deltaY;
}

/** The preview only shows: a click must not open links, submit forms or restart a server. */
function blockInteraction(event: Event): void {
    if (event instanceof KeyboardEvent || event.type.startsWith('key')) {
        const { key } = event as KeyboardEvent;
        if (key !== 'Enter' && key !== ' ') return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
}

/**
 * Draws `children` in a document of their own, at the real width of the chosen device and scaled to
 * fit: media queries, fixed bars and `<html>` attributes behave as on the page itself.
 */
export function PreviewFrame({
    viewport,
    scheme,
    label,
    children,
}: {
    readonly viewport: Viewport;
    readonly scheme: 'dark' | 'light';
    readonly label: string;
    readonly children: (frame: Window) => ReactNode;
}) {
    const holder = useRef<HTMLDivElement>(null);
    const iframe = useRef<HTMLIFrameElement>(null);
    const [frame, setFrame] = useState<Window | null>(null);
    const [size, setSize] = useState({ width: 0, height: 0 });

    useLayoutEffect(() => {
        const element = holder.current;
        if (element === null) return undefined;
        const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
        measure();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(measure);
        observer.observe(element);

        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (frame === null) return undefined;
        const target = frame.document;
        const { documentElement: root, head } = document;
        const mirror = () => mirrorRoot(root, target.documentElement, scheme);
        mirror();
        const rootObserver = new MutationObserver(mirror);
        rootObserver.observe(root, { attributes: true });
        const styleObserver = new MutationObserver(() => copyStyles(document, target));
        styleObserver.observe(head, { childList: true });

        return () => {
            rootObserver.disconnect();
            styleObserver.disconnect();
        };
    }, [frame, scheme]);

    const load = () => {
        const view = iframe.current?.contentWindow ?? null;
        if (view === null || view === frame) return;
        copyStyles(document, view.document);
        view.document.body.className = document.body.className;
        // A picture of pages: neither the keyboard nor a screen reader enters it.
        view.document.body.inert = true;
        view.addEventListener('wheel', scrollPage, { passive: true });
        for (const type of ['click', 'auxclick', 'submit', 'keydown', 'dragstart', 'contextmenu']) {
            view.addEventListener(type, blockInteraction, { capture: true });
        }
        setFrame(view);
    };

    const width = VIEWPORT_WIDTH[viewport];
    const scale = size.width === 0 ? 1 : Math.min(1, size.width / width);

    return (
        <div ref={holder} className='flex min-h-0 flex-1 justify-center overflow-hidden'>
            <div style={{ width: width * scale, height: '100%' }}>
                <iframe
                    ref={iframe}
                    title={label}
                    srcDoc={BLANK_DOCUMENT}
                    onLoad={load}
                    className='block border-0'
                    style={{
                        width,
                        height: size.height === 0 ? '100%' : size.height / scale,
                        transform: `scale(${scale})`,
                        transformOrigin: '0 0',
                    }}
                />
            </div>
            {frame !== null && createPortal(children(frame), frame.document.body)}
        </div>
    );
}
