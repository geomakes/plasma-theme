import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePlasmaSettings } from '../core/themeSettings';
import type { ServerFrameSectionProps } from '../shell/serverFrame';
import { useShellMounts } from '../shell/shellMounts';
import { DESKTOP_QUERY, useMediaQuery } from '../shell/useMediaQuery';
import { retainPowerHost } from './powerPresentation';
import { View } from '../core/panelHost';

/**
 * Frame section `top`: mounts the one `server.power` view where `power_dock` says.
 * - `sidebar`: into the shell's sidebar server header (desktop), else a floating dock.
 * - `topbar`: into the shell's top bar (desktop), else a floating dock.
 * - `dock` / `dock_labels`: a floating dock at the bottom centre of the viewport.
 * The shell owns the mount points (shellMounts.tsx); this component only fills them.
 */
export default function PowerHost(_props: ServerFrameSectionProps) {
    const mode = usePlasmaSettings().power_dock;
    const mounts = useShellMounts();
    const desktop = useMediaQuery(DESKTOP_QUERY);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        setReady(true);

        return retainPowerHost();
    }, []);

    // Wait one effect so a page header can yield the slots to this host before it draws them.
    if (!ready) return null;

    if (mode === 'sidebar') {
        if (desktop) {
            if (mounts.sidebarPower === null) return null;

            return createPortal(<View name='server.power' />, mounts.sidebarPower);
        }

        return (
            <div className='plasma-power-dock' data-plasma-power-dock='mobile'>
                <View name='server.power' />
            </div>
        );
    }

    if (mode === 'topbar') {
        if (desktop) {
            if (mounts.topbarPower === null) return null;

            return createPortal(<View name='server.power' />, mounts.topbarPower);
        }

        return (
            <div className='plasma-power-dock' data-plasma-power-dock='mobile'>
                <View name='server.power' />
            </div>
        );
    }

    return (
        <div className='plasma-power-dock' data-plasma-power-dock={mode}>
            <View name='server.power' />
        </div>
    );
}
