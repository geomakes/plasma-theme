import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ComponentType } from 'react';
import type { ExtensionSetupContext } from '@pterodactyl/sdk';
import { createExtensionTestHost, createTestServer, type ExtensionTestHost } from '@pterodactyl/sdk/testing';
import { serverFrameSections, type ServerFrameSectionProps } from '../shell/serverFrame';
import { registerPlasmaScreens, registerPlasmaServerChrome, registerPlasmaSlots } from './serverChrome';

interface Source {
    readonly source: { readonly uuid: string; readonly server: { readonly attributes: { readonly name: string } } };
}
vi.mock('../console/SideConsole', () => ({
    default: ({ data }: { readonly data: Source['source']['server'] }) => <p>{`side ${data.attributes.name}`}</p>,
}));
vi.mock('./announcementFeed', async (importOriginal) => ({
    ...(await importOriginal<typeof import('./announcementFeed')>()),
    useAnnouncements: (uuid: string) => ({
        isSuccess: true,
        data: ['topbar', 'above-content'].map((placement, id) => ({ id, placement, text: `${placement} ${uuid}` })),
    }),
}));
vi.mock('../i18n', () => ({ useT: () => ({ t: (key: string) => key }) }));
vi.mock('../console/RamUpgradeAlert', () => ({
    default: ({ source }: Source) => <p>{`ram ${source.uuid} ${source.server.attributes.name}`}</p>,
}));
vi.mock('../power/PowerHost', () => ({
    default: ({ server }: ServerFrameSectionProps) => <p>{`power ${server.uuid}`}</p>,
}));
vi.mock('../billing', () => ({
    ServerSidebarFooter: ({ data }: { readonly data: unknown }) => <p>{`footer ${String(data)}`}</p>,
}));

const server = {
    uuid: 'uuid-1',
    server: createTestServer({ name: 'Survival' }),
} as unknown as ServerFrameSectionProps['server'];
let panel: ExtensionTestHost | undefined;

beforeEach(() => registerPlasmaServerChrome());

afterEach(() => {
    cleanup();
    panel?.dispose();
    panel = undefined;
});

/** The text of every frame section of a server page, in order. */
async function expectSectionsAt(path: string, expected: readonly string[]): Promise<void> {
    panel = createExtensionTestHost({ path });
    const { Wrapper } = panel;
    const sections = [...serverFrameSections('top'), ...serverFrameSections('aboveContent')];
    const { container } = await act(async () =>
        render(
            <Wrapper>
                {sections.map(({ id, component: Section }) => (
                    <Section key={id} server={server} />
                ))}
            </Wrapper>
        )
    );
    // Each section loads its own chunk.
    await waitFor(() => expect([...container.querySelectorAll('p')].map((node) => node.textContent)).toEqual(expected));
}

describe('server frame sections', () => {
    test.each(['/server/abc/files', '/server/abc/files/dashboard', '/account'])(
        '%s gets the notices from the frame, for its own server',
        async (path) => {
            await expectSectionsAt(path, [
                'side Survival',
                'topbar uuid-1',
                'power uuid-1',
                'above-content uuid-1',
                'ram uuid-1 Survival',
            ]);
        }
    );

    test.each(['/server/abc', '/server/abc/dashboard'])(
        '%s draws its own notices, so the frame adds none',
        async (path) => {
            await expectSectionsAt(path, ['side Survival', 'power uuid-1']);
        }
    );

    test('registering again replaces the sections instead of repeating them', () => {
        registerPlasmaServerChrome();

        expect(serverFrameSections('top')).toHaveLength(3);
        expect(serverFrameSections('aboveContent').map(({ id }) => id)).toEqual([
            'plasma-announcements',
            'plasma-ram-alert',
        ]);
    });
});

test('the slot after the server navigation is the billing and player footer', async () => {
    const register = vi.fn();
    registerPlasmaSlots({ register } as unknown as ExtensionSetupContext['slots']);
    const [name, Footer] = register.mock.calls[0] as [string, ComponentType<{ readonly data: string }>];

    await act(async () => render(<Footer data='Survival' />));

    expect(name).toBe('server.navigation.after');
    expect(await screen.findByText('footer Survival')).not.toBeNull();
});

test('the dashboard screen loads the server overview', async () => {
    const register = vi.fn();
    registerPlasmaScreens({ register } as unknown as ExtensionSetupContext['screens']);
    const [id, load] = register.mock.calls[0] as [string, () => Promise<unknown>];

    expect(id).toBe('dashboard');
    expect(await load()).toBe(await import('./ServerOverview'));
});
