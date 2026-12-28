import { afterEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import type { AppLayoutLink, NavItem } from '@pterodactyl/sdk/theme';
import type { LinkBadge, ScreenBadgeRule, VisibleLink } from '../core/navModel';
import type { ResolvedCustomCategory, ResolvedCustomLink } from './customNavigation';
import {
    CustomCategoryBlock,
    CustomLinkItem,
    EverywhereLinks,
    NavSectionBlock,
    PanelNavItems,
    PrimaryNavLink,
    PrimaryNavList,
    SidebarHeader,
    type NavAppearance,
} from './SidebarNav';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');

    return { useT: useTestT };
});

let rendered: RenderedView | undefined;

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
});

function mount(element: Parameters<typeof renderWithTheme>[0]): HTMLElement {
    rendered = renderWithTheme(element);

    return rendered.container;
}

const NEW: LinkBadge = { text: 'New', background: 'rgb(1, 2, 3)', color: 'rgb(4, 5, 6)', icon: 'star' };
const PLAIN: LinkBadge = { text: 'Beta', background: null, color: null, icon: null };

function customLink(
    overrides: Partial<VisibleLink> = {},
    target: ResolvedCustomLink['target'] = { kind: 'href', href: '/shop', external: false }
): ResolvedCustomLink {
    return {
        link: { id: 1, label: 'Shop', url: '/shop', icon: null, newTab: false, badge: null, ...overrides },
        target,
        pathname: '/shop',
    };
}

function category(overrides: Partial<ResolvedCustomCategory> = {}): ResolvedCustomCategory {
    return { id: 1, label: 'Help', icon: null, links: [customLink()], ...overrides };
}

function navItem(overrides: Partial<NavItem> = {}): NavItem {
    return {
        id: 'files',
        label: 'Files',
        destination: { to: '/account' },
        icon: null,
        group: null,
        order: 0,
        exact: false,
        ...overrides,
    };
}

const glyph = (link: HTMLElement) => link.querySelector('svg')?.getAttribute('class') ?? '';

/** Icons chosen by name load on demand: waits until the star is drawn inside the element. */
const starIn = (element: HTMLElement) => waitFor(() => expect(glyph(element)).toContain('lucide-star'));

const NO_BADGES: ReadonlyMap<string, ScreenBadgeRule> = new Map();

describe('a custom link', () => {
    const link = () => screen.getByRole('link');

    test('opens a page of the site in the same tab', () => {
        mount(<CustomLinkItem entry={customLink()} variant='user' />);

        expect(link().getAttribute('href')).toBe('/shop');
        expect(link().hasAttribute('target')).toBe(false);
        expect(link().hasAttribute('rel')).toBe(false);
        expect(link().querySelector('svg')).toBeNull();
    });

    test('a page of the router keeps the new tab the administrator asked for', () => {
        const target = { kind: 'route', destination: { to: '/account' } } as const;
        mount(<CustomLinkItem entry={customLink({ newTab: true }, target)} variant='server' />);

        expect(link().getAttribute('href')).toBe('/account');
        expect(link().getAttribute('target')).toBe('_blank');
        expect(link().getAttribute('rel')).toBe('noopener noreferrer');
    });

    test('an external address always opens a new tab and says so with its mark', () => {
        const target = { kind: 'href', href: 'https://x.test', external: true } as const;
        mount(<CustomLinkItem entry={customLink({}, target)} variant='user' />);

        expect(link().getAttribute('target')).toBe('_blank');
        expect(link().querySelector('.plasma-nav-external')).not.toBeNull();
    });

    test.each([
        ['sidebar', null, null, true],
        ['bar', 'Shop', null, true],
        ['dock', 'Shop — New', null, false],
        ['rail', 'Shop — New', 'Shop', false],
    ] as const)('in the %s its title is %s and its label %s', (appearance, title, label, mark) => {
        const target = { kind: 'href', href: 'https://x.test', external: true } as const;
        mount(<CustomLinkItem entry={customLink({ badge: NEW }, target)} variant='user' appearance={appearance} />);

        expect(link().getAttribute('title')).toBe(title);
        expect(link().getAttribute('aria-label')).toBe(label);
        expect(link().querySelector('.plasma-nav-external') !== null).toBe(mark);
    });

    test('draws the badge with the colours and icon it was given, or none', async () => {
        mount(
            <ul>
                <CustomLinkItem entry={customLink({ badge: NEW })} variant='user' />
                <CustomLinkItem entry={customLink({ badge: PLAIN })} variant='user' />
            </ul>
        );
        const coloured = screen.getByText('New');
        const plain = screen.getByText('Beta');

        expect(coloured.style.backgroundColor).toBe('rgb(1, 2, 3)');
        expect(coloured.style.color).toBe('rgb(4, 5, 6)');
        await starIn(coloured);
        expect(plain.getAttribute('style') ?? '').toBe('');
        expect(plain.querySelector('svg')).toBeNull();
    });
});

describe('the panel items', () => {
    test('hides or labels the screen of an extension as its badge row says', () => {
        const badges = new Map<string, ScreenBadgeRule>([
            ['mc:hidden', { hidden: true, badge: null }],
            ['mc:players', { hidden: false, badge: NEW }],
        ]);
        mount(
            <PanelNavItems
                items={[
                    navItem({ id: 'hidden', label: 'Hidden', extensionId: 'mc' }),
                    navItem({ id: 'players', label: 'Players', extensionId: 'mc' }),
                    navItem({ id: 'map', label: 'Map', extensionId: 'mc' }),
                    // A core page is never matched by the row of an extension screen.
                    navItem({ id: 'hidden', label: 'Core page' }),
                ]}
                badges={badges}
                variant='server'
                appearance='rail'
            />
        );

        expect(screen.getAllByRole('link').map((link) => link.getAttribute('title'))).toEqual([
            'Players — New',
            'Map',
            'Core page',
        ]);
        expect(within(screen.getByRole('link', { name: 'Players' })).getByText('New')).not.toBeNull();
    });

    test('draws the design icon of its area, then the delivered one, then a neutral one', async () => {
        const item = (label: string, overrides: Partial<NavItem>) => navItem({ label, ...overrides });
        mount(
            <>
                <PanelNavItems
                    items={[
                        item('Design', { id: 'files', icon: 'star' }),
                        item('Delivered', { id: 'custom', icon: 'star' }),
                        item('Blank', { id: 'blank', icon: '' }),
                        item('None', { id: 'none', icon: null }),
                    ]}
                    badges={NO_BADGES}
                    variant='server'
                />
                <PanelNavItems items={[item('Nodes', { id: 'nodes' })]} badges={NO_BADGES} variant='admin' />
                <PanelNavItems
                    items={[item('Account files', { id: 'files', icon: 'star' })]}
                    badges={NO_BADGES}
                    variant='user'
                />
                <PanelNavItems
                    items={[item('Chosen', { id: 'files' })]}
                    icon='star'
                    badges={NO_BADGES}
                    variant='server'
                />
            </>
        );
        const icon = (name: string) => glyph(screen.getByRole('link', { name }));

        for (const name of ['Delivered', 'Account files', 'Chosen']) await starIn(screen.getByRole('link', { name }));
        expect(icon('Design')).toContain('lucide-folder');
        expect(icon('Blank')).not.toBe('');
        expect(icon('Blank')).toBe(icon('None'));
        expect(icon('None')).not.toContain('lucide-star');
        expect(icon('Nodes')).not.toBe(icon('None'));
    });
});

describe('the primary links', () => {
    const DASHBOARD: AppLayoutLink = {
        id: 'dashboard',
        label: 'Dashboard',
        destination: { to: '/' },
        exact: true,
        icon: 'layers',
    };

    test("draws the design's icon unless the administrator chose one", async () => {
        mount(
            <ul>
                <PrimaryNavLink link={DASHBOARD} variant='user' />
                <PrimaryNavLink link={{ ...DASHBOARD, label: 'Chosen' }} icon='star' variant='user' />
            </ul>
        );

        expect(glyph(screen.getByRole('link', { name: 'Dashboard' }))).toMatch(/lucide-(?!star)/);
        await starIn(screen.getByRole('link', { name: 'Chosen' }));
    });

    test('lists pages and custom links in the given order', () => {
        mount(
            <PrimaryNavList
                entries={[
                    { kind: 'custom', entry: customLink() },
                    { kind: 'page', page: DASHBOARD, icon: null },
                ]}
            />
        );

        expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Shop', 'Dashboard']);
    });
});

describe('categories and sections', () => {
    test('a category shows its caption and icon; one without a name shows only its links', async () => {
        const container = mount(
            <>
                <CustomCategoryBlock category={category({ icon: 'star' })} variant='user' />
                <CustomCategoryBlock category={category({ id: 2, label: '' })} variant='user' />
            </>
        );

        expect(container.querySelectorAll('p')).toHaveLength(1);
        await starIn(screen.getByText('Help').parentElement!);
        expect(screen.getAllByRole('link')).toHaveLength(2);
    });

    test('a server section draws its caption, its pages and its links', async () => {
        const entries = [
            { kind: 'page', page: navItem(), icon: null },
            { kind: 'page', page: navItem({ id: 'mc', label: 'Minecraft', extensionId: 'mc' }), icon: 'star' },
            { kind: 'custom', entry: customLink() },
        ] as const;
        const container = mount(
            <>
                <NavSectionBlock section={{ id: 'a', label: 'Mine', icon: 'star', entries }} badges={NO_BADGES} />
                <NavSectionBlock section={{ id: 'b', label: '', icon: null, entries: [] }} badges={NO_BADGES} />
            </>
        );

        expect(container.querySelectorAll('p')).toHaveLength(1);
        await starIn(screen.getByText('Mine'));
        expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Files', 'Minecraft', 'Shop']);
    });

    test('Everywhere links have a caption only when there are any', () => {
        expect(mount(<EverywhereLinks categories={[]} variant='user' />).textContent).toBe('');

        mount(<EverywhereLinks categories={[category({ label: '' })]} variant='user' />);
        expect(screen.getByText('Links')).not.toBeNull();
        expect(screen.getByRole('link', { name: 'Shop' })).not.toBeNull();
    });

    test.each<[NavAppearance, boolean]>([
        ['sidebar', false],
        ['rail', true],
        ['bar', true],
        ['dock', true],
    ])('in the %s the caption is only for screen readers: %s', (appearance, hidden) => {
        mount(
            <NavSectionBlock
                section={{ id: 'a', label: 'Mine', icon: null, entries: [] }}
                badges={NO_BADGES}
                appearance={appearance}
            />
        );

        expect(screen.getByText('Mine').classList.contains('sr-only')).toBe(hidden);
    });
});

test('the close button of the drawer closes it', () => {
    const onCloseDrawer = vi.fn();
    mount(<SidebarHeader brand='Plasma' search={null} onCloseDrawer={onCloseDrawer} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close navigation' }));

    expect(onCloseDrawer).toHaveBeenCalledOnce();
});
