import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import { http, queryClient, toast } from '@pterodactyl/sdk';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import type { AdminArea, AppLayoutModel, NavItem } from '@pterodactyl/sdk/theme';
import { Brand } from './Brand';
import { LanguageSwitcher } from './LanguageSwitcher';
import { usePlasmaLinks } from './plasmaLinks';
import { SchemeToggle } from './SchemeToggle';
import { CopyableAddress } from './serverChrome';
import { registerServerFrameSection, serverFrameSections } from './serverFrame';
import { resetTestLocale, setTestLocale } from './testI18n';
import { Topbar, type TopbarProps } from './Topbar';
import { useMediaQuery } from './useMediaQuery';
import { UserAvatar } from './UserAvatar';
import { UserMenu } from './UserMenu';
import * as clipboard from '../ui/clipboard';
import * as locale from '../core/locale';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');

    return { useT: useTestT };
});

let rendered: RenderedView | undefined;

beforeEach(() => resetTestLocale());

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, 'SiteConfiguration');
});

function mount(element: Parameters<typeof renderWithTheme>[0]): HTMLElement {
    rendered = renderWithTheme(element);

    return rendered.container;
}

function layoutModel(overrides: Partial<AppLayoutModel> = {}): AppLayoutModel {
    return {
        brand: { name: 'Pterodactyl', logoUrl: null },
        links: [{ id: 'dashboard', label: 'Dashboard', destination: { to: '/' }, exact: true, icon: 'layers' }],
        area: { kind: 'dashboard' },
        user: { uuid: 'u', username: 'alex', email: 'alex@example.test', avatar: null, rootAdmin: false },
        scheme: 'dark',
        preference: 'dark',
        schemes: ['dark', 'light'],
        setScheme: vi.fn(),
        signOut: vi.fn(),
        signingOut: false,
        ...overrides,
    };
}

describe('LanguageSwitcher', () => {
    test('shows the current language and stores the chosen one', () => {
        const store = vi.spyOn(locale, 'storeLocale').mockImplementation(() => undefined);
        setTestLocale('es');
        const container = mount(<LanguageSwitcher />);
        const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Language' });

        expect(select.value).toBe('es');
        expect(container.querySelector('[aria-hidden="true"]')?.textContent).toBe('ES');
        expect([...select.options].map((option) => option.textContent)).toEqual(['English', 'Español']);
        fireEvent.change(select, { target: { value: 'en' } });
        expect(store).toHaveBeenCalledExactlyOnceWith('en');
    });

    test('falls back to English for a language the theme does not offer', () => {
        setTestLocale('fr' as 'es');
        // The dictionary has no French; only the control is of interest.
        mount(<LanguageSwitcher />);

        expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Language' }).value).toBe('en');
    });
});

describe('CopyableAddress', () => {
    const press = () => fireEvent.click(screen.getByRole('button', { name: 'Copy server address 203.0.113.10:25565' }));

    test('copies the address and confirms it', async () => {
        const copy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
        const success = vi.spyOn(toast, 'success').mockReturnValue('toast');
        mount(<CopyableAddress address='203.0.113.10:25565' />);
        press();

        await waitFor(() => expect(success).toHaveBeenCalledExactlyOnceWith('Server address copied.'));
        expect(copy).toHaveBeenCalledExactlyOnceWith('203.0.113.10:25565');
    });

    test('says so when the browser refuses to copy', async () => {
        vi.spyOn(clipboard, 'copyText').mockResolvedValue(false);
        const success = vi.spyOn(toast, 'success').mockReturnValue('toast');
        const error = vi.spyOn(toast, 'error').mockReturnValue('toast');
        mount(<CopyableAddress address='203.0.113.10:25565' />);
        press();

        await waitFor(() => expect(error).toHaveBeenCalledExactlyOnceWith('Could not copy the server address.'));
        expect(success).not.toHaveBeenCalled();
    });

    test('a server without an address offers nothing to copy', () => {
        expect(mount(<CopyableAddress address={null} />).textContent).toBe('No address assigned');
        expect(screen.queryByRole('button')).toBeNull();
    });
});

describe('SchemeToggle', () => {
    test.each([
        ['dark', 'light', 'Switch to the light scheme'],
        ['light', 'dark', 'Switch to the dark scheme'],
    ] as const)('from %s it leads to %s', (scheme, next, name) => {
        const setScheme = vi.fn();
        mount(<SchemeToggle model={layoutModel({ scheme, setScheme })} />);
        fireEvent.click(screen.getByRole('button', { name }));

        expect(setScheme).toHaveBeenCalledExactlyOnceWith(next);
    });

    test('is absent when the theme has a single scheme', () => {
        expect(mount(<SchemeToggle model={layoutModel({ setScheme: null })} />).innerHTML).toBe('');
    });
});

describe('UserMenu', () => {
    const open = () => fireEvent.click(screen.getByRole('button', { name: /Account menu for alex/ }));

    test.each([
        ['Light', 'light'],
        ['Dark', 'dark'],
        ['System', 'system'],
    ] as const)('%s chooses that colour scheme', async (name, preference) => {
        const setScheme = vi.fn();
        mount(<UserMenu model={layoutModel({ setScheme })} variant='full' />);
        open();
        const choice = await screen.findByRole('menuitemcheckbox', { name });
        // The model prefers dark, and only that choice is marked.
        expect(choice.getAttribute('aria-checked')).toBe(String(preference === 'dark'));
        fireEvent.click(choice);

        expect(setScheme).toHaveBeenCalledExactlyOnceWith(preference);
    });

    test('a visitor with one scheme and no admin rights gets only the account and sign out', async () => {
        mount(<UserMenu model={layoutModel({ setScheme: null })} variant='compact' />);
        open();
        await screen.findByRole('menuitem', { name: 'Account' });

        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Account', 'Sign out']);
        expect(screen.queryByText('alex@example.test')).toBeNull();
    });
});

describe('UserAvatar', () => {
    test('shows the uploaded picture, or the initials without one', () => {
        const container = mount(<UserAvatar username='alex' image='/avatars/alex.png' />);
        expect(container.querySelector('img')?.getAttribute('src')).toBe('/avatars/alex.png');
        expect(container.textContent).toBe('');

        const initials = mount(<UserAvatar username='alex' image='' />);
        expect(initials.querySelector('img')).toBeNull();
        expect(initials.textContent).toBe('A');
    });
});

describe('Brand', () => {
    test('the site name wins over the panel name, and Plasma stands in for both', () => {
        const names = [
            ['Pterodactyl', ' Crimson '],
            ['Pterodactyl', '  '],
            ['  ', null],
        ].map(([name, siteName]) => {
            mount(<Brand brand={{ name: name ?? '', logoUrl: null }} siteName={siteName ?? null} />);

            return screen.getByRole('link').textContent;
        });

        expect(names).toEqual(['Crimson', 'Pterodactyl', 'Plasma']);
    });

    test('the compact mark keeps the name as its title', () => {
        const container = mount(<Brand brand={{ name: 'Acme', logoUrl: '/logo.png' }} siteName={null} compact />);

        expect(screen.getByRole('link').getAttribute('title')).toBe('Acme');
        expect(container.querySelector('img')?.getAttribute('src')).toBe('/logo.png');
        expect(container.textContent).toBe('');
    });
});

describe('Topbar', () => {
    const item = (id: string, label: string): NavItem => ({
        id,
        label,
        // The test page is at `/`, so this is the active item.
        destination: { to: '/' },
        icon: null,
        group: null,
        order: 0,
        exact: true,
    });

    function topbar(model: Partial<AppLayoutModel>, options: Partial<TopbarProps['options']> = {}): HTMLElement {
        return mount(
            <Topbar
                model={layoutModel(model)}
                options={{ visible: true, discordUrl: null, support: null, ...options }}
                drawerOpen={false}
                onToggleDrawer={vi.fn()}
                search={null}
            />
        );
    }

    const breadcrumb = () => screen.getByRole('navigation', { name: 'Breadcrumb' });

    test('the account breadcrumb names the open page and links back to the account', () => {
        topbar({ area: { kind: 'account', nav: { items: [item('ssh', 'SSH Keys')] } } });

        expect(breadcrumb().textContent).toBe('AccountSSH Keys');
        expect(breadcrumb().querySelector('a')?.getAttribute('href')).toBe('/account');
    });

    test.each([
        ['on the account page itself', [item('index', 'Profile')]],
        ['on a page the panel does not list', []],
    ])('the breadcrumb is just the account %s', (_case, items) => {
        topbar({ area: { kind: 'account', nav: { items } } });

        expect(breadcrumb().textContent).toBe('Account');
        expect(breadcrumb().querySelector('a')).toBeNull();
    });

    const admin = (...items: NavItem[]): AdminArea => ({
        kind: 'admin',
        nav: { items },
        user: { uuid: 'u', username: 'alex', email: 'alex@example.test' },
    });

    test('the admin title is the open page, or Administration', () => {
        topbar({ area: admin(item('nodes', 'Nodes')) });
        expect(screen.getByText('Nodes')).not.toBeNull();

        topbar({ area: admin() });
        expect(screen.getByText('Administration')).not.toBeNull();
    });

    test('an admin area without a dashboard link has no exit', () => {
        topbar({ links: [], area: admin() });

        expect(screen.queryByRole('link', { name: 'Exit to client area' })).toBeNull();
    });

    test('a support address by e-mail is named as such', () => {
        topbar({}, { support: { href: 'mailto:help@example.test', kind: 'email' } });

        expect(screen.getByRole('link', { name: 'E-mail support' }).getAttribute('href')).toBe(
            'mailto:help@example.test'
        );
    });

    test('offers the language only when the switcher is on', () => {
        topbar({});
        expect(screen.queryByRole('combobox', { name: 'Language' })).toBeNull();

        Reflect.set(window, 'SiteConfiguration', { theme: { settings: { language_switcher: true } } });
        topbar({});
        expect(screen.getByRole('combobox', { name: 'Language' })).not.toBeNull();
    });
});

describe('usePlasmaLinks', () => {
    beforeEach(() => queryClient.clear());
    afterEach(() => queryClient.clear());

    function Links() {
        return (
            <ul>
                {usePlasmaLinks().map((link) => (
                    <li key={link.id}>{link.label}</li>
                ))}
            </ul>
        );
    }

    test('is empty while loading, then lists the links of the administrator', async () => {
        const request = vi
            .spyOn(http, 'request')
            .mockResolvedValue({ data: { links: [{ id: 1, label: 'Wiki', url: '/wiki' }] } });
        mount(<Links />);
        expect(screen.queryAllByRole('listitem')).toEqual([]);

        expect(await screen.findByText('Wiki')).not.toBeNull();
        expect(request).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ method: 'get', url: '/api/client/extensions/plasma-theme/links' })
        );
    });
});

describe('useMediaQuery', () => {
    const original = window.matchMedia;
    afterEach(() => {
        window.matchMedia = original;
    });

    test('follows the viewport and stops listening when it leaves', () => {
        const listeners = new Set<() => void>();
        let matches = false;
        window.matchMedia = ((media: string) => ({
            media,
            get matches() {
                return matches;
            },
            addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
            removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
        })) as unknown as typeof window.matchMedia;
        const { result, unmount } = renderHook(() => useMediaQuery('(min-width: 1px)'));
        expect(result.current).toBe(false);

        act(() => {
            matches = true;
            listeners.forEach((listener) => listener());
        });
        expect(result.current).toBe(true);
        unmount();
        expect(listeners.size).toBe(0);
    });

    test('is false where the browser has no matchMedia', () => {
        Reflect.set(window, 'matchMedia', undefined);
        const { result } = renderHook(() => useMediaQuery('(min-width: 1px)'));

        expect(result.current).toBe(false);
    });
});

test('registering a server frame section again replaces it', () => {
    const first = () => <p>First</p>;
    const second = () => <p>Second</p>;
    registerServerFrameSection({ id: 'controls-spec', placement: 'top', component: first });
    registerServerFrameSection({ id: 'controls-spec', placement: 'top', component: second });

    const [section, ...others] = serverFrameSections('top').filter(({ id }) => id === 'controls-spec');
    expect(section?.component).toBe(second);
    expect(others).toEqual([]);
    expect(serverFrameSections('aboveContent').some(({ id }) => id === 'controls-spec')).toBe(false);
});
