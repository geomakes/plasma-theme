import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { useShellMounts } from '../shell/shellMounts';

/*
 * `server.power` is shared by the shell's sidebar status card (auto, driven by `power_dock`) and
 * by the dashboard/console page headers. The context changes only the Stitch button treatment:
 * `auto` keeps the configured dock/sidebar layout, `dashboard` and `console` render labelled
 * header buttons in the two Stitch styles. Permissions, enabled signals and kill confirmation
 * come from the view model in every case.
 *
 * The page headers also yield the `server.console.power.before/after` slots while the shell's one
 * `PowerHost` is mounted: extension power actions appear once per server page instead of once per
 * mounted header (plus the console kept hidden). A page rendered without that host keeps its
 * header's slots, so they are never lost.
 */

export type PowerPresentation = 'auto' | 'dashboard' | 'console';

const PowerPresentationContext = createContext<PowerPresentation>('auto');
const PowerSlotsContext = createContext(true);

export function PowerPresentationProvider({
    value,
    slots = true,
    children,
}: {
    readonly value: PowerPresentation;
    /** Whether this instance renders the `server.console.power.before/after` slots. */
    readonly slots?: boolean;
    readonly children: ReactNode;
}) {
    return (
        <PowerPresentationContext value={value}>
            <PowerSlotsContext value={slots}>{children}</PowerSlotsContext>
        </PowerPresentationContext>
    );
}

export function usePowerPresentation(): PowerPresentation {
    return useContext(PowerPresentationContext);
}

/** Whether the surrounding `server.power` instance owns the extension power slots. */
export function usePowerSlots(): boolean {
    return useContext(PowerSlotsContext);
}

let powerHostCount = 0;
const powerHostListeners = new Set<() => void>();

function emitPowerHost(): void {
    for (const listener of powerHostListeners) listener();
}

function subscribePowerHost(listener: () => void): () => void {
    powerHostListeners.add(listener);

    return () => {
        powerHostListeners.delete(listener);
    };
}

function powerHostPresent(): boolean {
    return powerHostCount > 0;
}

/** Registers a mounted shell `PowerHost`; returns its effect cleanup. */
export function retainPowerHost(): () => void {
    powerHostCount += 1;
    emitPowerHost();

    return () => {
        powerHostCount = Math.max(0, powerHostCount - 1);
        emitPowerHost();
    };
}

/**
 * Whether a page header's `server.power` instance should render the extension slots. The shell's
 * single `PowerHost` (or its sidebar/topbar power mounts) owns them once present, so the headers draw
 * only their buttons; a page rendered without that host (tests, previews) keeps the slots on its
 * header.
 */
export function useHeaderPowerSlots(): boolean {
    const mounts = useShellMounts();
    const hostPresent = useSyncExternalStore(subscribePowerHost, powerHostPresent, () => false);

    return mounts.sidebarPower === null && mounts.topbarPower === null && !hostPresent;
}
