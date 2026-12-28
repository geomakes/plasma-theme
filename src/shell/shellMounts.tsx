import { createContext, use, useMemo, useState } from 'react';

/*
 * Places inside `layout.app` that views rendered deeper (in a server's context) fill through a
 * portal: the shell owns where they sit, the server layout owns what goes there. Today: the power
 * controls in the `sidebar` and `topbar` modes of the `power_dock` setting.
 */

export interface ShellMounts {
    /** Below the server's name in the sidebar (power_dock = sidebar, desktop). */
    readonly sidebarPower: HTMLElement | null;
    /** At the end of the top bar (power_dock = topbar, desktop). */
    readonly topbarPower: HTMLElement | null;
}

export interface ShellMountRefs {
    readonly sidebarPower: (element: HTMLElement | null) => void;
    readonly topbarPower: (element: HTMLElement | null) => void;
}

export const ShellMountsContext = createContext<ShellMounts>({ sidebarPower: null, topbarPower: null });

/** The shell's mount points; each is null while the shell does not draw it. */
export function useShellMounts(): ShellMounts {
    return use(ShellMountsContext);
}

/** The mount elements, set by callback refs the shell puts on them, and the context value they make. */
export function useShellMountState(): { readonly refs: ShellMountRefs; readonly mounts: ShellMounts } {
    const [sidebarPower, setSidebarPower] = useState<HTMLElement | null>(null);
    const [topbarPower, setTopbarPower] = useState<HTMLElement | null>(null);
    const mounts = useMemo(() => ({ sidebarPower, topbarPower }), [sidebarPower, topbarPower]);
    const refs = useMemo(() => ({ sidebarPower: setSidebarPower, topbarPower: setTopbarPower }), []);

    return { refs, mounts };
}
