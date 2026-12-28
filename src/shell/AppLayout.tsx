import { useEffect, useState, type ReactNode } from 'react';
import { SpinnerOverlay } from '@pterodactyl/sdk';
import { type AppArea, type ViewProps } from '@pterodactyl/sdk/theme';
import { readBranding, readTopbar, useProviderConfig } from '../core/config';
import { applyStoredLocale } from '../core/locale';
import { usePlasmaSettings } from '../core/themeSettings';
import { useT } from '../i18n';
import { AdminSidebar } from './AdminSidebar';
import { Brand } from './Brand';
import { MobileBar } from './MobileBar';
import { ServerSidebar } from './ServerSidebar';
import { ShellMountsContext, useShellMountState } from './shellMounts';
import { ShellNav } from './shellNav';
import { DockShell, RailShell, ServerHeader, ServerTopbar } from './shellVariants';
import { sidebarSearchTriggerClass, topbarSearchTriggerClass } from './styles';
import { Topbar } from './Topbar';
import { UserSidebar } from './UserSidebar';
import { DESKTOP_QUERY, useMediaQuery } from './useMediaQuery';
import { cn } from '../ui/cn';
import { Main, View, usePanelLocation } from '../core/panelHost';
import { THEME_EDITOR_PATH } from '../core/extension';
import { stripTrailingSlashes } from '../core/paths';
import { EditorIntro } from '../editor/v2/EditorIntro';

type AreaKind = AppArea['kind'];

/** The Stitch page geometry of each area; the only gutter the page content gets. */
const MAIN_CLASS: Record<AreaKind, string> = {
    dashboard: 'mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-xl px-lg py-lg sm:px-xl sm:py-xl',
    account: 'flex w-full flex-1 flex-col gap-lg p-lg sm:p-xl',
    admin: 'mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-lg px-lg py-lg sm:px-xl sm:py-xl',
    server: 'flex min-h-0 min-w-0 flex-1 flex-col gap-lg px-lg py-lg sm:px-xl lg:overflow-y-auto',
};

/** The Stitch sidebar surface shared by the three area sidebars; the padding differs by area. */
const SIDEBAR_CLASS = [
    'plasma-sidebar w-sidebar shrink-0 min-h-screen sticky top-0 self-start z-30',
    'flex flex-col justify-between border-r border-light-outline',
    'bg-light-surface-container/75 backdrop-blur-md dark:border-dark-outline dark:bg-dark-surface-container/75',
].join(' ');

function AmbientOrbs() {
    return (
        <div className='pointer-events-none fixed inset-0 -z-10 overflow-hidden' aria-hidden='true'>
            <div className='plasma-orb-a absolute -left-48 -top-48 h-[640px] w-[640px] rounded-full bg-light-primary/10 blur-3xl dark:bg-dark-primary/10' />
            <div className='plasma-orb-b absolute -bottom-48 -right-48 h-[680px] w-[680px] rounded-full bg-light-secondary/5 blur-3xl dark:bg-dark-secondary/5' />
        </div>
    );
}

/**
 * `layout.app`: the Stitch app shell for every signed-in area. The ambient orbs sit behind the
 * whole page; the navigation lives where `shell_style` says: the Stitch sidebar (default), a
 * horizontal top bar, a floating icon rail or a bottom dock. Below `lg` (and on any server whose
 * top bar is hidden) the classic drawer + mobile bar remain. Every area keeps its own navigation,
 * slots and controls; the power controls mount in the server header at desktop.
 */
export default function AppLayout({ model, className, children }: ViewProps<'layout.app'>) {
    const { t } = useT('shell');
    const config = useProviderConfig();
    const branding = readBranding(config);
    const topbar = readTopbar(config);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const { refs, mounts } = useShellMountState();
    const { pathname } = usePanelLocation();
    const desktop = useMediaQuery(DESKTOP_QUERY);
    const settings = usePlasmaSettings();
    const { area } = model;
    const shellStyle = settings.shell_style;

    // `language_switcher`: re-apply the locale the user picked with the theme's switcher.
    useEffect(() => {
        if (settings.language_switcher === true) applyStoredLocale();
    }, [settings.language_switcher]);

    // `global_keybinds`: Ctrl/⌘+K opens the search dialog (its trigger is in the top bar or the
    // sidebar).
    useEffect(() => {
        if (settings.global_keybinds === false) return undefined;
        const onKey = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.altKey) return;
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
            const trigger = document.querySelector<HTMLButtonElement>('[data-plasma-search-trigger]');
            if (trigger === null) return;
            event.preventDefault();
            trigger.click();
        };
        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, [settings.global_keybinds]);

    // Close the drawer when one of its links navigates, or when the viewport grows to desktop.
    useEffect(() => setDrawerOpen(false), [pathname]);
    useEffect(() => {
        if (desktop) setDrawerOpen(false);
    }, [desktop]);

    useEffect(() => {
        if (!drawerOpen) return undefined;

        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setDrawerOpen(false);
        };
        const previousOverflow = document.body.style.overflow;
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';

        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = previousOverflow;
        };
    }, [drawerOpen]);

    const isServer = area.kind === 'server';
    const showTopbar = !isServer && topbar.visible;
    const searchInSidebar = !showTopbar;
    const iconSearch: ReactNode = <View name='app.search' className={sidebarSearchTriggerClass} />;
    const fieldSearch: ReactNode = <View name='app.search' className={topbarSearchTriggerClass} />;
    const search = searchInSidebar ? iconSearch : fieldSearch;
    const brand = <Brand brand={model.brand} siteName={branding.siteName} />;
    const brandMark = <Brand brand={model.brand} siteName={branding.siteName} compact />;
    const closeDrawer = () => setDrawerOpen(false);
    const toggleDrawer = () => setDrawerOpen((open) => !open);
    const sidebarClass = cn(SIDEBAR_CLASS, isServer ? 'p-md' : 'p-lg');
    const desktopScroll = isServer ? 'lg:h-screen lg:overflow-hidden' : 'lg:h-screen lg:overflow-y-auto';
    const sidebarSearch = searchInSidebar ? iconSearch : null;

    // The non-sidebar shell styles own the desktop chrome; below `lg` they keep the drawer shell.
    const customDesktop = desktop && shellStyle !== 'sidebar';
    let rail: ReactNode = null;
    let dock: ReactNode = null;
    let variantHeader: ReactNode = null;

    if (customDesktop) {
        if (shellStyle === 'topbar') {
            variantHeader =
                area.kind === 'server' ? (
                    <ServerTopbar model={model} area={area} brand={brand} search={iconSearch} powerMountRefs={refs} />
                ) : (
                    <Topbar
                        model={model}
                        options={topbar}
                        drawerOpen={false}
                        onToggleDrawer={toggleDrawer}
                        search={fieldSearch}
                        brand={brand}
                        nav={<ShellNav model={model} area={area} appearance='bar' />}
                    />
                );
        }

        if (shellStyle === 'rail') {
            rail = (
                <RailShell
                    model={model}
                    area={area}
                    brand={brandMark}
                    search={searchInSidebar ? iconSearch : null}
                    showExitAdmin={area.kind === 'admin' && !showTopbar}
                />
            );
            variantHeader =
                area.kind === 'server' ? (
                    <ServerHeader model={model} area={area} powerMountRefs={refs} />
                ) : showTopbar ? (
                    <Topbar
                        model={model}
                        options={topbar}
                        drawerOpen={drawerOpen}
                        onToggleDrawer={toggleDrawer}
                        search={fieldSearch}
                    />
                ) : null;
        }

        if (shellStyle === 'dock') {
            const ownsExtras = !isServer && !showTopbar;
            dock = (
                <DockShell
                    model={model}
                    area={area}
                    brand={brandMark}
                    search={ownsExtras ? iconSearch : null}
                    showAccount={ownsExtras}
                    showExitAdmin={ownsExtras && area.kind === 'admin'}
                />
            );
            variantHeader =
                area.kind === 'server' ? (
                    <ServerHeader model={model} area={area} powerMountRefs={refs} search={iconSearch} accountControls />
                ) : showTopbar ? (
                    <Topbar
                        model={model}
                        options={topbar}
                        drawerOpen={drawerOpen}
                        onToggleDrawer={toggleDrawer}
                        search={fieldSearch}
                        desktopAccount
                    />
                ) : null;
        }
    }

    const classicHeader = showTopbar ? (
        <Topbar model={model} options={topbar} drawerOpen={drawerOpen} onToggleDrawer={toggleDrawer} search={search} />
    ) : (
        <MobileBar model={model} brand={brand} drawerOpen={drawerOpen} onToggleDrawer={toggleDrawer} />
    );

    return (
        <ShellMountsContext value={mounts}>
            <div
                className={cn(
                    'plasma-shell relative flex min-h-screen w-full',
                    isServer && 'lg:h-screen lg:overflow-hidden',
                    className
                )}
                data-plasma-theme-layout=''
                data-plasma-area={area.kind}
                data-plasma-drawer={drawerOpen && !customDesktop ? 'open' : 'closed'}
                data-plasma-shell={shellStyle}
            >
                <AmbientOrbs />
                <SpinnerOverlay visible={model.signingOut} fixed />
                {area.kind === 'admin' && stripTrailingSlashes(pathname) === THEME_EDITOR_PATH && <EditorIntro />}
                {drawerOpen && !customDesktop && (
                    <div className='plasma-scrim lg:hidden' aria-hidden='true' onClick={closeDrawer} />
                )}
                {rail}

                {!customDesktop && (
                    <aside id='plasma-sidebar' aria-label={t('nav_menu')} className={cn(sidebarClass, desktopScroll)}>
                        {area.kind === 'server' ? (
                            <ServerSidebar
                                model={model}
                                area={area}
                                brand={brand}
                                search={sidebarSearch}
                                onCloseDrawer={closeDrawer}
                                powerMountRefs={refs}
                            />
                        ) : area.kind === 'admin' ? (
                            <AdminSidebar
                                model={model}
                                area={area}
                                brand={brand}
                                search={sidebarSearch}
                                onCloseDrawer={closeDrawer}
                            />
                        ) : (
                            <UserSidebar
                                model={model}
                                area={area}
                                brand={brand}
                                search={sidebarSearch}
                                onCloseDrawer={closeDrawer}
                            />
                        )}
                    </aside>
                )}

                <div className='flex min-h-0 min-w-0 flex-1 flex-col'>
                    {customDesktop ? variantHeader : classicHeader}
                    <Main
                        className={cn(
                            MAIN_CLASS[area.kind],
                            customDesktop && shellStyle === 'dock' && 'plasma-dock-main'
                        )}
                    >
                        {children}
                    </Main>
                </div>

                {dock}
            </div>
        </ShellMountsContext>
    );
}
