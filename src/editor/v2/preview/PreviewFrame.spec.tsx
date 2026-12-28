import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Viewport } from '../types';
import { PreviewFrame } from './PreviewFrame';

/*
 * The frame is a document of its own: these tests look at what reaches it (styles, `<html>`
 * attributes, size) and at what it lets through (nothing but scrolling and harmless keys).
 */

beforeAll(() => {
    // jsdom loads an empty document by itself; it does not implement srcdoc.
    Object.defineProperty(window.HTMLIFrameElement.prototype, 'srcdoc', {
        configurable: true,
        set: () => {
            // jsdom does not implement srcdoc; the component drives the frame document itself.
        },
    });
});

const added: Element[] = [];

function addToHead(html: string): Element {
    const template = document.createElement('template');
    template.innerHTML = html;
    const element = template.content.firstElementChild;
    if (element === null) throw new Error('No element');
    document.head.append(element);
    added.push(element);

    return element;
}

let holder = { width: 0, height: 0 };

beforeEach(() => {
    holder = { width: 0, height: 0 };
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => holder.width);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => holder.height);
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    for (const element of added.splice(0)) element.remove();
    for (const name of ['data-plasma-font', 'data-plasma-old', 'class', 'style']) {
        document.documentElement.removeAttribute(name);
    }
    document.body.removeAttribute('class');
});

function frameElement(): HTMLIFrameElement {
    return screen.getByTitle('Preview: Test');
}

function preview(viewport: Viewport = 'desktop', scheme: 'dark' | 'light' = 'dark') {
    return (
        <PreviewFrame viewport={viewport} scheme={scheme} label='Preview: Test'>
            {() => (
                <main>
                    <button type='button'>Start</button>
                </main>
            )}
        </PreviewFrame>
    );
}

async function open(viewport?: Viewport, scheme?: 'dark' | 'light') {
    const view = render(preview(viewport, scheme));
    const frame = await waitFor(() => {
        const inner = frameElement().contentDocument;
        const button = inner?.querySelector('button');
        if (inner === null || button === null || button === undefined) throw new Error('The frame is empty');

        return { document: inner, window: inner.defaultView as Window & typeof globalThis, button };
    });

    return { ...view, ...frame };
}

describe('what reaches the frame', () => {
    test('the stylesheets, with absolute addresses, and the classes of the body', async () => {
        addToHead('<link rel="stylesheet" href="/theme/plasma.css">');
        addToHead('<style>.plasma { color: red }</style>');
        addToHead('<meta name="plasma-meta" content="no">');
        document.body.className = 'plasma-body';

        const { document: inner } = await open();

        expect(inner.head.querySelector('link')?.getAttribute('href')).toBe(
            `${window.location.origin}/theme/plasma.css`
        );
        expect(inner.head.querySelector('style')?.textContent).toBe('.plasma { color: red }');
        expect(inner.head.querySelector('meta[name="plasma-meta"]')).toBeNull();
        expect(inner.body.className).toBe('plasma-body');
        expect(inner.body.inert).toBe(true);
    });

    test('a stylesheet the page loads later', async () => {
        const { document: inner } = await open();
        expect(inner.head.textContent).not.toContain('.late');

        act(() => void addToHead('<style>.late { color: blue }</style>'));

        await waitFor(() => expect(inner.head.textContent).toContain('.late'));
    });

    test('the attributes of <html> as they change, always in the scheme of the preview', async () => {
        const root = document.documentElement;
        root.className = 'dark plasma-root';
        root.setAttribute('data-plasma-old', '1');

        const { document: inner, rerender } = await open('desktop', 'light');
        const mirrored = inner.documentElement;
        expect([...mirrored.classList].sort()).toEqual(['light', 'plasma-root']);
        expect(mirrored.style.colorScheme).toBe('light');
        expect(mirrored.getAttribute('data-plasma-old')).toBe('1');

        root.removeAttribute('data-plasma-old');
        root.setAttribute('data-plasma-font', 'geist');
        await waitFor(() => expect(mirrored.getAttribute('data-plasma-font')).toBe('geist'));
        expect(mirrored.hasAttribute('data-plasma-old')).toBe(false);
        expect(mirrored.classList.contains('light')).toBe(true);

        rerender(preview('desktop', 'dark'));
        expect(mirrored.classList.contains('dark')).toBe(true);
        expect(mirrored.classList.contains('light')).toBe(false);
        expect(mirrored.style.colorScheme).toBe('dark');
    });
});

describe('the size of the frame', () => {
    test.each([
        ['desktop', 640, '1280px', 'scale(0.5)', '1000px'],
        ['tablet', 410, '820px', 'scale(0.5)', '1000px'],
        ['mobile', 640, '390px', 'scale(1)', '500px'],
    ] as const)('%s in a %ipx pane', async (viewport, width, frameWidth, transform, height) => {
        holder = { width, height: 500 };

        await open(viewport);

        const { style } = frameElement();
        expect(style.width).toBe(frameWidth);
        expect(style.transform).toBe(transform);
        expect(style.height).toBe(height);
    });

    test('follows the pane while it is resized and stops watching when it closes', async () => {
        const watched: { readonly resize: () => void; readonly element: Element }[] = [];
        const disconnect = vi.fn();
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(private readonly resize: () => void) {}
                observe(element: Element): void {
                    watched.push({ resize: this.resize, element });
                }
                unobserve(): void {}
                disconnect = disconnect;
            }
        );
        const { container, unmount } = await open('desktop');
        expect(frameElement().style.transform).toBe('scale(1)');
        expect(watched.map(({ element }) => element)).toEqual([container.firstElementChild]);

        holder = { width: 320, height: 200 };
        act(() => watched[0]?.resize());
        expect(frameElement().style.transform).toBe('scale(0.25)');
        expect(frameElement().style.height).toBe('800px');

        unmount();
        expect(disconnect).toHaveBeenCalledTimes(1);
    });

    test('still measures once where ResizeObserver does not exist', async () => {
        vi.stubGlobal('ResizeObserver', undefined);
        holder = { width: 640, height: 0 };

        await open('desktop');

        expect(frameElement().style.transform).toBe('scale(0.5)');
        expect(frameElement().style.height).toBe('100%');
    });
});

describe('what the frame lets through', () => {
    test.each([
        ['click', {}, true],
        ['submit', {}, true],
        ['contextmenu', {}, true],
        ['dragstart', {}, true],
        ['keydown', { key: 'Enter' }, true],
        ['keydown', { key: ' ' }, true],
        ['keydown', { key: 'Tab' }, false],
    ] as const)('%s %j is blocked: %s', async (type, init, blocked) => {
        const { window: view, button } = await open();
        const reached = vi.fn();
        button.addEventListener(type, reached);
        const options = { bubbles: true, cancelable: true, ...init };
        const event = type === 'keydown' ? new view.KeyboardEvent(type, options) : new view.Event(type, options);

        button.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(blocked);
        expect(reached).toHaveBeenCalledTimes(blocked ? 0 : 1);
    });

    test('the wheel scrolls the page, unless it fits', async () => {
        const { window: view, document: inner } = await open();
        const main = inner.querySelector('main');
        if (main === null) throw new Error('No page');
        let contentHeight = 400;
        Object.defineProperty(main, 'clientHeight', { value: 400 });
        Object.defineProperty(main, 'scrollHeight', { get: () => contentHeight });
        const turn = () => inner.body.dispatchEvent(new view.WheelEvent('wheel', { bubbles: true, deltaY: 120 }));

        turn();
        expect(main.scrollTop).toBe(0);

        contentHeight = 2000;
        turn();
        turn();
        expect(main.scrollTop).toBe(240);
    });
});
