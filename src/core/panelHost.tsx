import { createContext, use, type ComponentProps, type ComponentType, type ReactElement } from 'react';
import {
    PanelLink as EnginePanelLink,
    resolvePanelDestination,
    useCurrentServer as useEngineServer,
    useCurrentUser as useEngineUser,
    usePanelLocation as useEngineLocation,
    useServerPermission as useEnginePermission,
    useServerResources as useEngineResources,
    type PanelDestination,
    type SdkServer as Server,
    type SdkServerResources as ServerResources,
} from '@pterodactyl/sdk';
import {
    Main as EngineMain,
    Navigation as EngineNavigation,
    Slot as EngineSlot,
    View as EngineView,
    useActiveNavItem as useEngineActiveNavItem,
    useTheme as useEngineTheme,
    type NavItem,
    type ViewName,
} from '@pterodactyl/sdk/theme';

/*
 * What the panel engine gives the theme's pages: the current route and server, nested views, slots
 * and links. The pages import it from here instead of the SDK so the Theme Editor's preview can draw
 * the real pages, with sample data, although the browser is on the editor's route. Without a host
 * everything is the SDK's own.
 */

type CurrentUser = ReturnType<typeof useEngineUser>;

export interface PanelHost {
    readonly pathname: string;
    /** The document window the pages are drawn in; its width decides their layout. */
    readonly window: Window;
    readonly scheme: 'dark' | 'light';
    readonly user: CurrentUser;
    readonly server: Server | undefined;
    readonly resources: ServerResources;
    /** The components of the nested views, already bound to their sample models. */
    readonly views: Partial<Record<ViewName, ComponentType<never>>>;
    /** The theme's own slot components; other extensions are not part of the preview. */
    readonly slots: Readonly<Record<string, ComponentType<never>>>;
}

export const PanelHostContext = createContext<PanelHost | null>(null);

/** The preview's host, or null on a real panel page. */
export function usePanelHost(): PanelHost | null {
    return use(PanelHostContext);
}

function HostedView({ name, ...props }: { readonly name: ViewName }): ReactElement | null {
    const host = usePanelHost();
    if (host === null) return <EngineView {...(props as ComponentProps<typeof EngineView>)} name={name} />;
    const Component = host.views[name] as ComponentType<object> | undefined;

    return Component === undefined ? null : <Component {...props} />;
}

export const View = HostedView as unknown as typeof EngineView;

function HostedSlot({ name, ...props }: { readonly name: string }): ReactElement | null {
    const host = usePanelHost();
    if (host === null) {
        const Slot = EngineSlot as unknown as ComponentType<{ readonly name: string }>;

        return <Slot {...props} name={name} />;
    }
    const Component = host.slots[name] as ComponentType<object> | undefined;

    return Component === undefined ? null : <Component {...props} />;
}

export const Slot = HostedSlot as unknown as typeof EngineSlot;

/** The page's main landmark. The SDK draws one per page, which in the editor is the editor's own. */
export function Main({ className, children }: ComponentProps<typeof EngineMain>) {
    const host = usePanelHost();

    return host === null ? (
        <EngineMain {...(className === undefined ? {} : { className })}>{children}</EngineMain>
    ) : (
        <main className={className}>{children}</main>
    );
}

function pathnameOf(destination: PanelDestination): string | null {
    try {
        return resolvePanelDestination(destination).pathname;
    } catch {
        return null;
    }
}

function isActive(pathname: string, target: string | null, exact: boolean): boolean {
    if (target === null) return false;

    return pathname === target || (!exact && target !== '/' && pathname.startsWith(`${target}/`));
}

/** The SDK's link; in the preview, an anchor marked active against the preview's own route. */
export function PanelLink({ destination, exact, includeSearch, ...props }: ComponentProps<typeof EnginePanelLink>) {
    const host = usePanelHost();
    if (host === null) {
        return (
            <EnginePanelLink
                {...props}
                destination={destination}
                {...(exact === undefined ? {} : { exact })}
                {...(includeSearch === undefined ? {} : { includeSearch })}
            />
        );
    }
    const target = pathnameOf(destination);
    const active = isActive(host.pathname, target, exact ?? false);

    return (
        <a
            {...(active ? { 'data-status': 'active', 'aria-current': 'page' as const } : {})}
            {...props}
            href={target ?? '/'}
        />
    );
}

export function NavigationLink({ item, ...props }: { readonly item: NavItem } & ComponentProps<'a'>) {
    return <PanelLink {...props} destination={item.destination} exact={item.exact} />;
}

export function Navigation({ items, children }: ComponentProps<typeof EngineNavigation>) {
    const host = usePanelHost();
    if (host === null) return <EngineNavigation items={items}>{children}</EngineNavigation>;

    return items.map((item) =>
        children(item, { active: isActive(host.pathname, pathnameOf(item.destination), item.exact), badge: null })
    );
}

export function useActiveNavItem(items: readonly NavItem[]): NavItem | undefined {
    const host = usePanelHost();
    const active = useEngineActiveNavItem(items);

    return host === null
        ? active
        : items.find((item) => isActive(host.pathname, pathnameOf(item.destination), item.exact));
}

export function usePanelLocation(): ReturnType<typeof useEngineLocation> {
    const host = usePanelHost();
    const location = useEngineLocation();

    return host === null ? location : { ...location, pathname: host.pathname };
}

export function useCurrentServer(): Server | undefined {
    const host = usePanelHost();
    const server = useEngineServer();

    return host === null ? server : host.server;
}

export function useCurrentServerRequired(): Server {
    const server = useCurrentServer();
    if (server === undefined) throw new Error('This page needs a server.');

    return server;
}

/** The host is fixed for as long as a page is mounted, so the same hook runs on every render. */
export function useCurrentUser(): CurrentUser {
    const host = usePanelHost();

    return host === null ? useEngineUser() : host.user;
}

export function useServerPermission(...input: Parameters<typeof useEnginePermission>): boolean {
    const host = usePanelHost();
    const permitted = useEnginePermission(...input);

    return host === null ? permitted : true;
}

export function useServerResources(uuid: string): {
    readonly data: ServerResources | undefined;
    readonly isPending: boolean;
} {
    const host = usePanelHost();
    const query = useEngineResources(host === null ? uuid : '');

    return host === null ? query : { data: host.resources, isPending: false };
}

export function useTheme(): ReturnType<typeof useEngineTheme> {
    const host = usePanelHost();
    const theme = useEngineTheme();

    return host === null ? theme : { ...theme, scheme: host.scheme };
}
