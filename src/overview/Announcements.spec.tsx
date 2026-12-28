import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ServerNoticeSource } from './noticeSource';
import { AnnouncementCards, AnnouncementStrip } from './Announcements';
import { resetTestLocale } from './testI18n';

/** jsdom in this SDK test setup has no Storage; the theme only needs the Storage interface. */
function memoryStorage(): Storage {
    const data = new Map<string, string>();

    return {
        get length() {
            return data.size;
        },
        clear: () => data.clear(),
        getItem: (key) => data.get(key) ?? null,
        key: (index) => [...data.keys()][index] ?? null,
        removeItem: (key) => {
            data.delete(key);
        },
        setItem: (key, value) => {
            data.set(key, value);
        },
    };
}

beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { value: memoryStorage(), configurable: true, writable: true });
    Object.defineProperty(window, 'sessionStorage', { value: memoryStorage(), configurable: true, writable: true });
});

const useAnnouncementsMock = vi.fn();

vi.mock('./announcementFeed', () => ({
    useAnnouncements: (...args: unknown[]) => useAnnouncementsMock(...args),
    splitByPlacement: (list: readonly { placement: string }[]) => ({
        strip: list.filter((announcement) => announcement.placement === 'topbar'),
        cards: list.filter((announcement) => announcement.placement !== 'topbar'),
    }),
}));

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');

    return { useT: (group: string) => useTestT(group) };
});

const source = { uuid: 'server-uuid' } as unknown as ServerNoticeSource;

function announcement(id: number, overrides: Record<string, unknown> = {}) {
    return {
        id,
        enabled: true,
        variation: 'split',
        placement: 'topbar',
        type: 'info',
        icon: null,
        title: `Title ${id}`,
        text: `Text ${id}`,
        button_label: null,
        button_link: null,
        is_permanent: true,
        expires_at: null,
        order: 0,
        ...overrides,
    };
}

function success(...data: ReturnType<typeof announcement>[]) {
    return { isSuccess: true, isPending: false, isError: false, isFetching: false, error: null, data };
}

afterEach(() => {
    cleanup();
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetTestLocale();
    useAnnouncementsMock.mockReset();
});

describe('inline announcements', () => {
    test('the topbar strip renders in the page flow (not a floating layer) and its X dismisses it for good', async () => {
        useAnnouncementsMock.mockReturnValue(success(announcement(101)));

        const { container } = render(<AnnouncementStrip source={source} />);

        await waitFor(() =>
            expect(container.querySelector('[data-plasma-notice="announcement-strip"]')).not.toBeNull()
        );
        const strip = container.querySelector<HTMLElement>('[data-plasma-notice="announcement-strip"]')!;
        expect(strip.textContent).toContain('Title 101');
        expect(strip.textContent).toContain('Text 101');
        // No fixed layer / portal: the notice is part of the page.
        expect(document.getElementById('plasma-notice-layer')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Dismiss announcement' }));

        await waitFor(() => expect(container.querySelector('[data-plasma-notice="announcement-strip"]')).toBeNull());
        expect(window.localStorage.length).toBeGreaterThan(0);
        expect(window.localStorage.key(0)).toContain('plasma:announcement:101:');

        // A reload (fresh mount) keeps it dismissed.
        cleanup();
        const again = render(<AnnouncementStrip source={source} />);
        await waitFor(() => expect(again.container.querySelector('[data-plasma-notice]')).toBeNull());
    });

    test('with several topbar announcements the first shows and the rest open from the "more" button', async () => {
        useAnnouncementsMock.mockReturnValue(success(announcement(111), announcement(112), announcement(113)));

        const { container } = render(<AnnouncementStrip source={source} />);

        await waitFor(() =>
            expect(container.querySelector('[data-plasma-notice="announcement-strip"]')).not.toBeNull()
        );
        expect(container.textContent).toContain('Title 111');
        const more = screen.getByRole('button', { name: '2 more announcements' });
        fireEvent.click(more);
        await waitFor(() => expect(document.body.textContent).toContain('Title 112'));
    });

    test('above-content announcements render as cards in the flow and each has its own X', async () => {
        useAnnouncementsMock.mockReturnValue(
            success(
                announcement(201, { placement: 'above', title: 'Maintenance tonight', text: 'Back at 22:00' }),
                announcement(202, { placement: 'above', title: 'New map', text: 'Try it now' })
            )
        );

        const { container } = render(<AnnouncementCards source={source} />);

        await waitFor(() => expect(container.querySelectorAll('[data-plasma-notice="announcement"]').length).toBe(2));
        expect(container.textContent).toContain('Maintenance tonight');

        fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss announcement' })[0]!);

        await waitFor(() => expect(container.querySelectorAll('[data-plasma-notice="announcement"]').length).toBe(1));
        expect(container.textContent).not.toContain('Maintenance tonight');
        expect(container.textContent).toContain('New map');
    });

    test('a failed announcement read shows an alert with retry and a dismiss', async () => {
        const refetch = vi.fn();
        useAnnouncementsMock.mockReturnValue({
            isSuccess: false,
            isPending: false,
            isError: true,
            isFetching: false,
            error: new Error('boom'),
            refetch,
            data: undefined,
        });

        const { container } = render(<AnnouncementCards source={source} />);

        await waitFor(() =>
            expect(container.querySelector('[data-plasma-notice="announcements-error"]')).not.toBeNull()
        );
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(refetch).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Dismiss announcement' }));
        await waitFor(() => expect(container.querySelector('[data-plasma-notice="announcements-error"]')).toBeNull());
    });

    test('the loading skeleton is decorative and stays in the flow', async () => {
        useAnnouncementsMock.mockReturnValue({
            isSuccess: false,
            isPending: true,
            isError: false,
            isFetching: true,
            error: null,
            data: undefined,
        });

        const { container } = render(<AnnouncementCards source={source} />);

        const skeleton = container.querySelector('[data-plasma-notice="announcements-loading"]');
        expect(skeleton).not.toBeNull();
        expect(skeleton?.getAttribute('aria-hidden')).toBe('true');
        expect(skeleton?.getAttribute('role')).toBeNull();
    });

    test('the whole announcement card carries the colour of its type, not only the icon', async () => {
        useAnnouncementsMock.mockReturnValue(success(announcement(301, { type: 'warning' })));

        const { container } = render(<AnnouncementStrip source={source} />);

        await waitFor(() =>
            expect(container.querySelector('[data-plasma-notice="announcement-strip"]')).not.toBeNull()
        );
        const strip = container.querySelector<HTMLElement>('[data-plasma-notice="announcement-strip"]')!;
        expect(strip.getAttribute('data-plasma-type')).toBe('warning');
        expect(strip.className).toContain('bg-light-warning/10');
        expect(strip.className).toContain('border-light-warning/30');
        expect(strip.querySelector('strong')?.className).toContain('text-light-warning');
        expect(strip.querySelector('strong')?.className).toContain('dark:text-dark-warning');
    });

    test('an above-content card of another type is tinted with that type', async () => {
        useAnnouncementsMock.mockReturnValue(success(announcement(302, { placement: 'above', type: 'success' })));

        const { container } = render(<AnnouncementCards source={source} />);

        await waitFor(() => expect(container.querySelector('[data-plasma-notice="announcement"]')).not.toBeNull());
        const card = container.querySelector<HTMLElement>('[data-plasma-notice="announcement"]')!;
        expect(card.className).toContain('bg-light-success/10');
        expect(card.className).toContain('dark:bg-dark-success/10');
        expect(card.querySelector('h2')?.className).toContain('text-light-success');
    });
});

describe('untrusted announcement content', () => {
    test('renders HTML and script payloads as literal text, never as active elements', async () => {
        const payload = {
            title: '<script>window.__plasmaXss = 1</script>',
            text: '<img src=x onerror="window.__plasmaXss=2"><svg onload="window.__plasmaXss=3"></svg>',
        };
        useAnnouncementsMock.mockReturnValue(success(announcement(401, payload)));

        const { container } = render(<AnnouncementStrip source={source} />);

        await waitFor(() =>
            expect(container.querySelector('[data-plasma-notice="announcement-strip"]')).not.toBeNull()
        );
        expect(container.querySelectorAll('script')).toHaveLength(0);
        expect(container.querySelectorAll('img')).toHaveLength(0);
        // Icons are the only legitimate SVGs; the payload's <svg onload> must not become an element.
        expect(container.querySelector('[onerror], [onload], [onclick]')).toBeNull();
        expect(container.querySelectorAll('svg[onload], svg[onerror]')).toHaveLength(0);
        expect(container.textContent).toContain(payload.title);
        expect(container.textContent).toContain(payload.text);
        expect((window as unknown as { __plasmaXss?: number }).__plasmaXss).toBeUndefined();
    });

    test('a card renders hostile button links as plain text, never as anchors', async () => {
        for (const link of [
            'javascript:window.__plasmaXss=4',
            'data:text/html,<script>alert(1)</script>',
            '//evil.example',
            '/\\evil.example',
        ]) {
            useAnnouncementsMock.mockReturnValue(
                success(announcement(402, { placement: 'above', button_label: 'Open', button_link: link }))
            );
            const { container, unmount } = render(<AnnouncementCards source={source} />);
            await waitFor(() => expect(container.querySelector('[data-plasma-notice="announcement"]')).not.toBeNull());
            // An unsafe target drops the whole action: no anchor and no orphan button label.
            expect(container.querySelector('a'), `anchor for ${link}`).toBeNull();
            expect(container.querySelector('[onclick]'), `handler for ${link}`).toBeNull();
            expect(container.textContent).not.toContain('Open');
            expect((window as unknown as { __plasmaXss?: number }).__plasmaXss).toBeUndefined();
            unmount();
        }
    });

    test('a card badges external links with target=_blank and rel=noopener noreferrer', async () => {
        useAnnouncementsMock.mockReturnValue(
            success(
                announcement(403, { placement: 'above', button_label: 'Open', button_link: 'https://example.com/docs' })
            )
        );
        const { container } = render(<AnnouncementCards source={source} />);

        await waitFor(() => expect(container.querySelector('[data-plasma-notice="announcement"]')).not.toBeNull());
        const anchor = container.querySelector<HTMLAnchorElement>('a')!;
        expect(anchor.getAttribute('href')).toBe('https://example.com/docs');
        expect(anchor.getAttribute('target')).toBe('_blank');
        expect(anchor.getAttribute('rel')).toBe('noopener noreferrer');
    });

    test('a same-site button link stays an in-app anchor without target or rel', async () => {
        useAnnouncementsMock.mockReturnValue(
            success(announcement(404, { placement: 'above', button_label: 'Store', button_link: '/store' }))
        );
        const { container } = render(<AnnouncementCards source={source} />);

        await waitFor(() => expect(container.querySelector('[data-plasma-notice="announcement"]')).not.toBeNull());
        const anchor = container.querySelector<HTMLAnchorElement>('a')!;
        expect(anchor.getAttribute('href')).toBe('/store');
        expect(anchor.getAttribute('target')).toBeNull();
        expect(anchor.getAttribute('rel')).toBeNull();
    });
});

describe('what an announcement looks like', () => {
    const card = (overrides: Record<string, unknown>) => {
        useAnnouncementsMock.mockReturnValue(success(announcement(501, { placement: 'above', ...overrides })));

        return render(<AnnouncementCards source={source} />).container.querySelector<HTMLElement>(
            '[data-plasma-notice="announcement"]'
        );
    };

    test.each([
        ['border', 'border', 'border-s-4'],
        ['outline', 'outline', 'bg-transparent'],
        ['solid', 'solid', 'bg-light-error/20'],
        ['split', 'split', 'bg-light-error/10'],
        ['neon', 'split', 'bg-light-error/10'],
    ])('variation %s is drawn as %s', (variation, drawn, className) => {
        const element = card({ variation, type: 'error' });

        expect(element?.dataset.plasmaVariation).toBe(drawn);
        expect(element?.classList.contains(className)).toBe(true);
    });

    test('a card needs a title or a text, and draws only the one it has', () => {
        const titled = card({ title: 'Only a title', text: null });
        expect(titled?.querySelector('h2')?.textContent).toBe('Only a title');
        expect(titled?.querySelector('p')).toBeNull();
        cleanup();

        const worded = card({ title: null, text: 'Only a text' });
        expect(worded?.querySelector('h2')).toBeNull();
        expect(worded?.querySelector('p')?.textContent).toBe('Only a text');
        cleanup();

        expect(card({ title: '  ', text: null })).toBeNull();
    });

    test('a link without a label is not a button', () => {
        expect(card({ button_label: ' ', button_link: '/store' })?.querySelector('a')).toBeNull();
    });
});

describe('the topbar strip', () => {
    const strip = (...list: ReturnType<typeof announcement>[]) => {
        useAnnouncementsMock.mockReturnValue(success(...list));

        return render(<AnnouncementStrip source={source} />).container;
    };

    test('separates a title from its text and omits whichever is missing', () => {
        expect(strip(announcement(601)).querySelector('p')?.textContent).toBe('Title 601 Text 601');
        cleanup();
        expect(strip(announcement(602, { text: null })).querySelector('p')?.textContent).toBe('Title 602');
        cleanup();
        expect(strip(announcement(603, { title: null })).querySelector('p')?.textContent).toBe('Text 603');
    });

    test('its action opens other sites in a new tab and own pages in this one', () => {
        strip(announcement(604, { button_label: 'Docs', button_link: 'https://example.com/docs' }));
        const external = screen.getByRole('link', { name: 'Docs' });
        expect([external.getAttribute('target'), external.getAttribute('rel')]).toEqual([
            '_blank',
            'noopener noreferrer',
        ]);
        cleanup();

        strip(announcement(605, { button_label: 'Store', button_link: '/store' }));
        expect(screen.getByRole('link', { name: 'Store' }).hasAttribute('target')).toBe(false);
    });

    test('the dialog lists every announcement and closes again', async () => {
        strip(announcement(606), announcement(607));
        fireEvent.click(screen.getByRole('button', { name: '1 more announcement' }));

        const dialog = await screen.findByRole('dialog');
        expect(dialog.querySelectorAll('[data-plasma-notice="announcement"]')).toHaveLength(2);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('draws nothing until the announcements arrive, or when there are none for it', () => {
        expect(strip(announcement(608, { placement: 'above' })).childElementCount).toBe(0);
        cleanup();
        useAnnouncementsMock.mockReturnValue({ isSuccess: false, isPending: true, isError: false });
        expect(render(<AnnouncementStrip source={source} />).container.childElementCount).toBe(0);
    });
});

test('no cards are drawn when every announcement is for the topbar', () => {
    useAnnouncementsMock.mockReturnValue(success(announcement(701)));

    expect(render(<AnnouncementCards source={source} />).container.childElementCount).toBe(0);
});
