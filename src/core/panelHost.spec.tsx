import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { Component, type ReactElement, type ReactNode } from 'react';
import { createExtensionTestHost, createTestServer, type ExtensionTestHost } from '@pterodactyl/sdk/testing';
import type { NavItem } from '@pterodactyl/sdk/theme';
import type { PanelDestination } from '@pterodactyl/sdk';
import {
    Main,
    Navigation,
    NavigationLink,
    PanelHostContext,
    PanelLink,
    Slot,
    View,
    useActiveNavItem,
    useCurrentServer,
    useCurrentServerRequired,
    useCurrentUser,
    usePanelLocation,
    useServerPermission,
    useServerResources,
    useTheme,
    type PanelHost,
} from './panelHost';

const sampleServer = createTestServer({ name: 'Sample', identifier: 'sample01' });
const sampleResources = { object: 'stats', attributes: { current_state: 'running' } } as PanelHost['resources'];
const sampleUser = { username: 'sample' } as unknown as PanelHost['user'];

const preview: PanelHost = {
    pathname: '/server/sample01/files',
    window,
    scheme: 'light',
    user: sampleUser,
    server: sampleServer,
    resources: sampleResources,
    views: {
        'server.stats': ({ className }: { readonly className?: string }) => <p className={className}>Sample stats</p>,
    },
    slots: { 'server.navigation.after': ({ data }: { readonly data: string }) => <p>Slot for {data}</p> },
};

let panel: ExtensionTestHost | undefined;

afterEach(() => {
    cleanup();
    panel?.dispose();
    panel = undefined;
});

/** The panel around the page; with a host, the page is drawn inside the Theme Editor's preview. */
function wrapperFor(host: PanelHost | null, options: Parameters<typeof createExtensionTestHost>[0] = {}) {
    panel = createExtensionTestHost(options);
    const { Wrapper } = panel;

    return ({ children }: { readonly children?: ReactNode }) => (
        <Wrapper>
            <PanelHostContext value={host}>{children}</PanelHostContext>
        </Wrapper>
    );
}

/** The router of the panel draws its page after the first render. */
const settled = <T,>(draw: () => T): Promise<T> => act(async () => draw());

const inPreview = (element: ReactElement, host: Partial<PanelHost> = {}) =>
    settled(() => render(element, { wrapper: wrapperFor({ ...preview, ...host }) }));

function navItem(id: string, destination: PanelDestination, exact = false): NavItem {
    return { id, label: id, destination, icon: null, group: null, order: 0, exact };
}

const params = { id: 'sample01' };
const consoleItem = navItem('console', { to: '/server/$id', params }, true);
const filesItem = navItem('files', { to: '/server/$id/files', params });
const unknownItem = navItem('unknown', { extension: 'missing', screen: 'nowhere' });

describe('inside the preview', () => {
    test('a nested view is the sample one with its props, and an unknown view draws nothing', async () => {
        const { container } = await inPreview(
            <>
                <View name='server.stats' className='wide' />
                <View name='server.graphs' />
            </>
        );

        expect(screen.getByText('Sample stats').className).toBe('wide');
        expect(container.querySelectorAll('p')).toHaveLength(1);
    });

    test('a slot draws only the components of the theme itself', async () => {
        const slot = (name: string) => {
            const Named = Slot as unknown as (props: { readonly name: string; readonly data: string }) => ReactNode;

            return <Named name={name} data='Sample' />;
        };
        const { container } = await inPreview(
            <>
                {slot('server.navigation.after')}
                {slot('server.console.before')}
            </>
        );

        expect(container.textContent).toBe('Slot for Sample');
    });

    test('the page keeps its own main landmark', async () => {
        await inPreview(<Main className='page'>Content</Main>);

        const main = screen.getByRole('main');
        expect(main.className).toBe('page');
        expect(main.textContent).toBe('Content');
    });

    test.each([
        ['its own page', '/server/sample01/files', undefined, true],
        ['a page below it', '/server/sample01/files/edit', undefined, true],
        ['a page below it, when exact', '/server/sample01/files/edit', true, false],
        ['its own page, when exact', '/server/sample01/files', true, true],
        ['a page that only starts the same', '/server/sample01/files-old', undefined, false],
        ['another page', '/server/sample01', undefined, false],
    ])('a link on %s', async (_case, pathname, exact, active) => {
        await inPreview(
            <PanelLink
                destination={{ to: '/server/$id/files', params }}
                className='link'
                {...(exact === undefined ? {} : { exact })}
            >
                Files
            </PanelLink>,
            { pathname }
        );

        const link = screen.getByRole('link', { name: 'Files' });
        expect(link.getAttribute('href')).toBe('/server/sample01/files');
        expect(link.className).toBe('link');
        expect(link.getAttribute('aria-current')).toBe(active ? 'page' : null);
        expect(link.getAttribute('data-status')).toBe(active ? 'active' : null);
    });

    test('the home link is active only at home', async () => {
        const home = <PanelLink destination={{ to: '/' }}>Home</PanelLink>;

        await inPreview(home, { pathname: '/account' });
        expect(screen.getByRole('link').hasAttribute('aria-current')).toBe(false);
        cleanup();

        await inPreview(home, { pathname: '/' });
        expect(screen.getByRole('link').getAttribute('aria-current')).toBe('page');
    });

    test('a link to a screen the preview does not know leads home instead of failing', async () => {
        await inPreview(<NavigationLink item={unknownItem}>Unknown</NavigationLink>, { pathname: '/' });

        const link = screen.getByRole('link', { name: 'Unknown' });
        expect(link.getAttribute('href')).toBe('/');
        expect(link.hasAttribute('aria-current')).toBe(false);
    });

    test('the navigation marks the item of the previewed page', async () => {
        const { container } = await inPreview(
            <Navigation items={[consoleItem, filesItem, unknownItem]}>
                {(item, { active, badge }) => <i key={item.id}>{`${item.id}:${active}:${badge}`}</i>}
            </Navigation>
        );

        expect([...container.querySelectorAll('i')].map((node) => node.textContent)).toEqual([
            'console:false:null',
            'files:true:null',
            'unknown:false:null',
        ]);
    });

    test('hooks answer with the sample instead of the panel', async () => {
        const other = createTestServer({ name: 'Real', permissions: [], owner: false });
        const { result } = await settled(() =>
            renderHook(
                () => ({
                    active: useActiveNavItem([consoleItem, filesItem]),
                    pathname: usePanelLocation().pathname,
                    server: useCurrentServer(),
                    required: useCurrentServerRequired(),
                    user: useCurrentUser(),
                    permitted: useServerPermission('file.*'),
                    resources: useServerResources('any'),
                    scheme: useTheme().scheme,
                }),
                { wrapper: wrapperFor(preview, { server: other }) }
            )
        );

        expect(result.current.active?.id).toBe('files');
        expect(result.current.pathname).toBe('/server/sample01/files');
        expect(result.current.server).toBe(sampleServer);
        expect(result.current.required).toBe(sampleServer);
        expect(result.current.user).toBe(sampleUser);
        expect(result.current.permitted).toBe(true);
        expect(result.current.resources).toEqual({ data: sampleResources, isPending: false });
        expect(result.current.scheme).toBe('light');
    });
});

describe('on a real panel page', () => {
    test('hooks answer with what the panel knows', async () => {
        const server = createTestServer({ name: 'Real', permissions: ['control.console'], owner: false });
        const { result } = await settled(() =>
            renderHook(
                () => ({
                    server: useCurrentServerRequired(),
                    files: useServerPermission('file.*'),
                    console: useServerPermission('control.console'),
                    active: useActiveNavItem([filesItem]),
                }),
                { wrapper: wrapperFor(null, { server }) }
            )
        );

        expect(result.current.server.attributes.name).toBe('Real');
        expect(result.current.files).toBe(false);
        expect(result.current.console).toBe(true);
        expect(result.current.active).toBeUndefined();
    });

    test('links and the main landmark are the ones of the SDK', async () => {
        await settled(() =>
            render(
                <Main>
                    <PanelLink destination={{ to: '/account' }} exact includeSearch>
                        Account
                    </PanelLink>
                </Main>,
                { wrapper: wrapperFor(null, { path: '/account' }) }
            )
        );

        const link = screen.getByRole('link', { name: 'Account' });
        expect(screen.getByRole('main').contains(link)).toBe(true);
        expect(link.getAttribute('href')).toBe('/account');
        expect(link.getAttribute('aria-current')).toBe('page');
    });

    test('a page that needs a server says so when there is none', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        class Caught extends Component<{ readonly children: ReactNode }, { readonly message: string | null }> {
            override state = { message: null };
            static getDerivedStateFromError = (reason: Error) => ({ message: reason.message });
            override render() {
                return this.state.message ?? this.props.children;
            }
        }
        const NeedsServer = () => useCurrentServerRequired().attributes.name;

        const { container } = await inPreview(
            <Caught>
                <NeedsServer />
            </Caught>,
            { server: undefined }
        );

        expect(container.textContent).toBe('This page needs a server.');
        error.mockRestore();
    });
});
