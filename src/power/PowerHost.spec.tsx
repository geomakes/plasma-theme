import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { act } from '@testing-library/react';
import { preloadTheme, renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme } from '@pterodactyl/sdk/theme';
import { PanelHostContext, type PanelHost } from '../core/panelHost';
import { resetThemeOverlay, setThemeSettingsPreview } from '../core/themeOverlay';
import type { ServerFrameSectionProps } from '../shell/serverFrame';
import { ShellMountsContext, type ShellMounts } from '../shell/shellMounts';
import PowerHost from './PowerHost';
import { useHeaderPowerSlots } from './powerPresentation';

const themes = [defineTheme({})];
const host = { window, views: { 'server.power': () => <p>Power</p> } } as unknown as PanelHost;
let desktop = true;
let mounts: { readonly sidebarPower: HTMLElement; readonly topbarPower: HTMLElement };
let rendered: RenderedView | undefined;

function HeaderSlots() {
    return <output>{String(useHeaderPowerSlots())}</output>;
}

function show(mode: string, shell: Partial<ShellMounts> = mounts): HTMLElement {
    setThemeSettingsPreview({ power_dock: mode });
    rendered = renderWithTheme(
        <PanelHostContext value={host}>
            <ShellMountsContext value={{ sidebarPower: null, topbarPower: null, ...shell }}>
                <PowerHost {...({} as ServerFrameSectionProps)} />
            </ShellMountsContext>
        </PanelHostContext>,
        { themes }
    );

    return rendered.container;
}

beforeAll(() => preloadTheme(themes));

beforeEach(() => {
    desktop = true;
    mounts = { sidebarPower: document.createElement('div'), topbarPower: document.createElement('div') };
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: desktop && query === '(min-width: 64rem)',
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
    }));
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    act(() => resetThemeOverlay());
    vi.unstubAllGlobals();
});

describe('on a desktop', () => {
    test.each([
        ['sidebar', 'Power', ''],
        ['topbar', '', 'Power'],
    ])('%s fills only its own place in the shell', (mode, sidebar, topbar) => {
        const container = show(mode);

        expect(mounts.sidebarPower.textContent).toBe(sidebar);
        expect(mounts.topbarPower.textContent).toBe(topbar);
        expect(container.textContent).toBe('');
    });

    test.each([
        ['sidebar', 'topbarPower'],
        ['topbar', 'sidebarPower'],
    ] as const)('%s draws nothing while the shell has not made its place', (mode, other) => {
        const container = show(mode, { [other]: mounts[other] });

        expect(container.textContent).toBe('');
        expect(mounts[other].textContent).toBe('');
    });

    test.each(['dock', 'dock_labels'])('%s floats over the page', (mode) => {
        const container = show(mode);

        const dock = container.querySelector<HTMLElement>('.plasma-power-dock');
        expect(dock?.dataset.plasmaPowerDock).toBe(mode);
        expect(dock?.textContent).toBe('Power');
        expect(mounts.sidebarPower.textContent).toBe('');
    });
});

test.each(['sidebar', 'topbar'])('on a phone, %s becomes a floating dock because its place is hidden', (mode) => {
    desktop = false;
    const container = show(mode);

    expect(container.querySelector<HTMLElement>('.plasma-power-dock')?.dataset.plasmaPowerDock).toBe('mobile');
    expect(container.textContent).toBe('Power');
    expect(mounts.sidebarPower.textContent).toBe('');
    expect(mounts.topbarPower.textContent).toBe('');
});

test('page headers give up the extension slots only while a power host is mounted', () => {
    function Page({ withHost }: { readonly withHost: boolean }) {
        return (
            <PanelHostContext value={host}>
                <HeaderSlots />
                {withHost && <PowerHost {...({} as ServerFrameSectionProps)} />}
            </PanelHostContext>
        );
    }
    const slots = () => document.querySelector('output')?.textContent;

    rendered = renderWithTheme(<Page withHost={false} />, { themes });
    expect(slots()).toBe('true');
    rendered = renderWithTheme(<Page withHost />, { themes });
    expect(slots()).toBe('false');
    rendered = renderWithTheme(<Page withHost={false} />, { themes });
    expect(slots()).toBe('true');
});
