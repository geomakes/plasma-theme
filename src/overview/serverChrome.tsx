import { lazy, Suspense, type ComponentProps } from 'react';
import type { ExtensionSetupContext } from '@pterodactyl/sdk';
import { registerServerFrameSection, type ServerFrameSectionProps } from '../shell/serverFrame';
import { usePanelLocation } from '../core/panelHost';

/*
 * Registration of the server-area pieces that are not views: the `dashboard` screen, the
 * billing/player-count navigation slot and the server-wide frame sections (side console,
 * announcements, RAM alert and the floating power dock). Everything heavy is loaded lazily so
 * the theme entry stays small.
 */

const LazySideConsole = lazy(() => import('../console/SideConsole'));
const LazySidebarFooter = lazy(() => import('../billing').then((module) => ({ default: module.ServerSidebarFooter })));

/**
 * The side console stays a fixed drawer, but its terminal view needs the server runtime. The
 * shell's sidebar slot renders outside `ServerContext.Provider`; the server layout's frame
 * sections render inside it, so the drawer is mounted from `registerPlasmaServerChrome`.
 */
function SideConsoleSection({ server }: ServerFrameSectionProps) {
    return (
        <Suspense fallback={null}>
            <LazySideConsole data={server.server} />
        </Suspense>
    );
}

function SidebarFooterSlot(props: ComponentProps<typeof LazySidebarFooter>) {
    return (
        <Suspense fallback={null}>
            <LazySidebarFooter {...props} />
        </Suspense>
    );
}

/** `screens.register('dashboard', …)`: the overview extension screen at `/server/<id>/dashboard`. */
export function registerPlasmaScreens(screens: ExtensionSetupContext['screens']): void {
    screens.register('dashboard', () => import('./ServerOverview'));
}

/** The server navigation slot the shell renders: billing and player count after the navigation. */
export function registerPlasmaSlots(slots: ExtensionSetupContext['slots']): void {
    slots.register('server.navigation.after', SidebarFooterSlot);
}

const LazyAnnouncementStrip = lazy(() =>
    import('./Announcements').then((module) => ({ default: module.AnnouncementStrip }))
);
const LazyAnnouncementCards = lazy(() =>
    import('./Announcements').then((module) => ({ default: module.AnnouncementCards }))
);
const LazyRamAlert = lazy(() => import('../console/RamUpgradeAlert'));
const LazyPowerHost = lazy(() => import('../power/PowerHost'));

/**
 * The console and the server dashboard render the notices inline after their stats row
 * (`ServerNotices`); the frame sections must stay silent on those two screens so the same
 * announcements are not shown twice. Every other server page still gets them from the frame.
 */
function useNoticesInPage(): boolean {
    const { pathname } = usePanelLocation();
    const parts = pathname.split('/').filter((part) => part !== '');

    return parts[0] === 'server' && (parts.length === 2 || (parts.length === 3 && parts[2] === 'dashboard'));
}

function AnnouncementStripSection(props: ServerFrameSectionProps) {
    if (useNoticesInPage()) return null;

    return (
        <Suspense fallback={null}>
            <LazyAnnouncementStrip source={{ uuid: props.server.uuid, server: props.server.server }} />
        </Suspense>
    );
}

function AnnouncementCardsSection(props: ServerFrameSectionProps) {
    if (useNoticesInPage()) return null;

    return (
        <Suspense fallback={null}>
            <LazyAnnouncementCards source={{ uuid: props.server.uuid, server: props.server.server }} />
        </Suspense>
    );
}

function RamAlertSection(props: ServerFrameSectionProps) {
    if (useNoticesInPage()) return null;

    return (
        <Suspense fallback={null}>
            <LazyRamAlert source={{ uuid: props.server.uuid, server: props.server.server }} />
        </Suspense>
    );
}

function PowerHostSection(props: ServerFrameSectionProps) {
    return (
        <Suspense fallback={null}>
            <LazyPowerHost {...props} />
        </Suspense>
    );
}

/**
 * Registers the five server frame sections. `layout.server` must place `serverFrameSections('top')`
 * above the page and `serverFrameSections('aboveContent')` above the page content (see
 * `src/shell/serverFrame.ts`). Idempotent: registering again replaces the same ids.
 */
export function registerPlasmaServerChrome(): void {
    registerServerFrameSection({ id: 'plasma-side-console', placement: 'top', component: SideConsoleSection });
    registerServerFrameSection({
        id: 'plasma-announcements-strip',
        placement: 'top',
        component: AnnouncementStripSection,
    });
    registerServerFrameSection({ id: 'plasma-power-dock', placement: 'top', component: PowerHostSection });
    registerServerFrameSection({
        id: 'plasma-announcements',
        placement: 'aboveContent',
        component: AnnouncementCardsSection,
    });
    registerServerFrameSection({ id: 'plasma-ram-alert', placement: 'aboveContent', component: RamAlertSection });
}
