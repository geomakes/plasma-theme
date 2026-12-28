import { afterEach, expect, test } from 'vitest';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { SdkServer as Server } from '@pterodactyl/sdk';
import { createExtensionTestHost, createTestServer, type ExtensionTestHost } from '@pterodactyl/sdk/testing';
import { PanelHostContext, type PanelHost } from '../core/panelHost';
import { TonePill } from './StatusPill';
import { useDocumentTitle } from './useDocumentTitle';
import { useServerLiveStatus } from './useServerLiveStatus';

let panel: ExtensionTestHost | undefined;

afterEach(() => {
    cleanup();
    panel?.dispose();
    panel = undefined;
});

async function statusOf(state: string | undefined, attributes: Record<string, unknown> = {}) {
    const base = createTestServer({});
    const server = { ...base, attributes: { ...base.attributes, ...attributes } } as Server;
    panel = createExtensionTestHost({ server });
    const { Wrapper } = panel;
    const resources =
        state === undefined ? undefined : { attributes: { current_state: state, resources: { uptime: 61_000 } } };
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
        <Wrapper>
            <PanelHostContext value={{ resources } as unknown as PanelHost}>{children}</PanelHostContext>
        </Wrapper>
    );

    return (await act(async () => renderHook(() => useServerLiveStatus(server), { wrapper }))).result.current;
}

test.each([
    ['running', 'running', 61_000],
    ['starting', 'starting', 61_000],
    ['stopping', 'stopping', 61_000],
    ['offline', 'offline', null],
    ['stopped', 'offline', null],
    ['paused', null, null],
    [undefined, null, null],
])('the reported state %s reads as %s with uptime %s', async (reported, state, uptimeMs) => {
    expect(await statusOf(reported)).toEqual({ state, conflict: null, uptimeMs, loading: false });
});

test('a server in conflict has no uptime, whatever it reports', async () => {
    expect(await statusOf('running', { status: 'suspended' })).toMatchObject({
        conflict: 'suspended',
        uptimeMs: null,
    });
});

test('the page titles the document while it is active and restores the title after', () => {
    document.title = 'Panel';
    const { rerender, unmount } = renderHook(({ title }: { title: string | null }) => useDocumentTitle(title), {
        initialProps: { title: 'Survival | Console' as string | null },
    });
    expect(document.title).toBe('Survival | Console');

    rerender({ title: null });
    expect(document.title).toBe('Panel');
    rerender({ title: 'Survival | Files' });
    expect(document.title).toBe('Survival | Files');
    unmount();
    expect(document.title).toBe('Panel');
});

test('a previewed page leaves the title of the editor alone', () => {
    document.title = 'Theme Editor';
    renderHook(() => useDocumentTitle('Survival | Console'), {
        wrapper: ({ children }: { readonly children: ReactNode }) => (
            <PanelHostContext value={{} as PanelHost}>{children}</PanelHostContext>
        ),
    });

    expect(document.title).toBe('Theme Editor');
});

test('a status pill says its state in words beside its tone', () => {
    render(<TonePill label='Suspended' tone='danger' className='ml-sm' />);

    const pill = screen.getByRole('status');
    expect(pill.textContent).toBe('Suspended');
    expect(pill.dataset.plasmaTone).toBe('danger');
    expect(pill.classList.contains('text-light-error')).toBe(true);
    expect(pill.classList.contains('ml-sm')).toBe(true);
});
