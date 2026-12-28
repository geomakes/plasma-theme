import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from '@pterodactyl/sdk';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DEFAULT_THEME_FORM, PROVIDER_DEFAULTS } from '../../../editorModel';
import {
    deleteInstalledEgg,
    fetchEggCatalog,
    fetchInstalledEggs,
    importCatalogEgg,
    refreshEggCatalog,
    type EggCatalogEntryData,
    type InstalledEgg,
} from '../../../editorApi';
import type { SectionProps } from '../../types';
import EggCatalogueSection from './EggCatalogueSection';

const sdkMock = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
    usePanelNavigate: () => sdkMock.navigate,
}));

vi.mock('../../../editorApi', () => ({
    fetchEggCatalog: vi.fn(),
    fetchInstalledEggs: vi.fn(),
    importCatalogEgg: vi.fn(),
    refreshEggCatalog: vi.fn(),
    deleteInstalledEgg: vi.fn(),
}));

const entry = (id: string, name: string, description: string, category: string): EggCatalogEntryData => ({
    id,
    name,
    description,
    category,
    source_url: `https://eggs.pterodactyl.io/egg/${id}`,
});

const PAPER = entry('games-paper', 'Paper', 'High performance Minecraft server.', 'games');
const RUST = entry('games-rust', 'Rust', 'Survival game server with oxide support.', 'games');
const N8N = entry('applications-n8n', 'N8n', 'Workflow automation for busy teams.', 'applications');
const BUN = entry('generic-bun', 'Bun', 'A fast JavaScript runtime and toolkit.', 'generic');
const CATALOG: readonly EggCatalogEntryData[] = [RUST, N8N, PAPER, BUN];

const INSTALLED: readonly InstalledEgg[] = [
    { id: 7, name: 'Paper' },
    { id: 8, name: 'Vanilla Minecraft' },
];

function sectionProps(search = ''): SectionProps {
    return {
        provider: { ...PROVIDER_DEFAULTS },
        theme: { ...DEFAULT_THEME_FORM },
        secrets: { billing_api_key: '', billing_api_identifier: '', billing_api_secret: '', captcha_secret_key: '' },
        secretConfigured: {
            billing_api_key: false,
            billing_api_identifier: false,
            billing_api_secret: false,
            captcha_secret_key: false,
        },
        onProvider: vi.fn(),
        onSecret: vi.fn(),
        onTheme: vi.fn(),
        onImage: vi.fn(async () => undefined),
        search,
        tab: '',
        onTab: vi.fn(),
        onPreview: vi.fn(),
    };
}

function renderEggs(search = '') {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    return render(
        <QueryClientProvider client={client}>
            <EggCatalogueSection {...sectionProps(search)} full />
        </QueryClientProvider>
    );
}

function cardFor(name: string): HTMLElement {
    return screen.getByRole('article', { name });
}

function visibleEggNames(): string[] {
    return screen.queryAllByRole('article').map((card) => card.getAttribute('aria-label') ?? '');
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchEggCatalog).mockResolvedValue(CATALOG);
    vi.mocked(fetchInstalledEggs).mockResolvedValue(INSTALLED);
    vi.mocked(importCatalogEgg).mockResolvedValue({ id: 42, name: 'Rust' });
    vi.mocked(refreshEggCatalog).mockResolvedValue(undefined);
    vi.mocked(deleteInstalledEgg).mockResolvedValue(undefined);
});

afterEach(() => cleanup());

describe('the Egg Catalogue screen', () => {
    test('renders the Stitch header, counts, search, category tabs and egg cards', async () => {
        renderEggs();

        expect(screen.getByRole('heading', { level: 1, name: 'Egg Catalogue' })).not.toBeNull();
        expect(
            screen.getByText('Install verified Pterodactyl eggs or import a custom JSON definition in one click.')
        ).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Sync Catalogue' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Import Egg JSON' })).not.toBeNull();
        expect(screen.getByRole('searchbox', { name: 'Search eggs' })).not.toBeNull();

        await waitFor(() => expect(screen.getByText('2 installed · 4 available')).not.toBeNull());
        expect(visibleEggNames()).toEqual(['Bun', 'N8n', 'Paper', 'Rust']);
        expect(screen.getByRole('button', { name: 'All (4)' }).getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByRole('button', { name: 'Games' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Applications' })).not.toBeNull();

        // Paper is installed in the Panel (matched by name) and shows the Installed state.
        expect(within(cardFor('Paper')).getByText('Installed')).not.toBeNull();
        expect(within(cardFor('Rust')).getByRole('button', { name: /Install Egg/ })).not.toBeNull();
        // Only installed eggs can be deleted.
        expect(within(cardFor('Paper')).getByRole('button', { name: 'Delete Paper egg' })).toHaveProperty(
            'disabled',
            false
        );
        expect(within(cardFor('Rust')).getByRole('button', { name: 'Delete Rust egg' })).toHaveProperty(
            'disabled',
            true
        );
    });

    test('filters by search and by category, and shows the empty state', async () => {
        renderEggs();
        await waitFor(() => expect(visibleEggNames()).toHaveLength(4));

        fireEvent.change(screen.getByRole('searchbox', { name: 'Search eggs' }), { target: { value: 'rust' } });
        expect(visibleEggNames()).toEqual(['Rust']);

        fireEvent.change(screen.getByRole('searchbox', { name: 'Search eggs' }), { target: { value: '' } });
        fireEvent.click(screen.getByRole('button', { name: 'Applications' }));
        expect(visibleEggNames()).toEqual(['N8n']);

        fireEvent.click(screen.getByRole('button', { name: 'All (4)' }));
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search eggs' }), {
            target: { value: 'no-such-egg' },
        });
        expect(screen.getByText('No eggs match this category')).not.toBeNull();
    });

    test('installs an egg from the catalogue and it becomes Installed', async () => {
        vi.mocked(fetchInstalledEggs)
            .mockResolvedValueOnce(INSTALLED)
            .mockResolvedValue([...INSTALLED, { id: 42, name: 'Rust' }]);
        renderEggs();
        await waitFor(() => expect(visibleEggNames()).toHaveLength(4));

        fireEvent.click(within(cardFor('Rust')).getByRole('button', { name: /Install Egg/ }));

        await waitFor(() => expect(importCatalogEgg).toHaveBeenCalledWith('games-rust'));
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Rust installed.'));
        await waitFor(() => expect(within(cardFor('Rust')).getByText('Installed')).not.toBeNull());
    });

    test('deletes an installed egg after confirmation', async () => {
        renderEggs();
        await waitFor(() => expect(visibleEggNames()).toHaveLength(4));

        fireEvent.click(within(cardFor('Paper')).getByRole('button', { name: 'Delete Paper egg' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete egg' }));

        await waitFor(() => expect(deleteInstalledEgg).toHaveBeenCalledWith(7));
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Egg deleted.'));
    });

    test('syncs the catalogue and links to the JSON import', async () => {
        renderEggs();
        await waitFor(() => expect(visibleEggNames()).toHaveLength(4));
        vi.mocked(fetchEggCatalog).mockResolvedValue([
            ...CATALOG,
            entry('games-terraria', 'Terraria', '2D sandbox.', 'games'),
        ]);

        fireEvent.click(screen.getByRole('button', { name: 'Sync Catalogue' }));
        await waitFor(() => expect(refreshEggCatalog).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(fetchEggCatalog).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.getByText('2 installed · 5 available')).not.toBeNull());
    });

    test('Import Egg JSON goes to the Panel eggs page', async () => {
        renderEggs();
        await waitFor(() => expect(visibleEggNames()).toHaveLength(4));

        fireEvent.click(screen.getByRole('button', { name: 'Import Egg JSON' }));
        expect(sdkMock.navigate).toHaveBeenCalledWith({ to: '/panel/eggs' });
    });

    test('shows loading, then a catalogue error that a retry recovers from', async () => {
        vi.mocked(fetchEggCatalog).mockRejectedValueOnce(new Error('Catalogue offline'));
        renderEggs();

        expect(screen.getByRole('status', { name: 'Loading the egg catalogue' })).not.toBeNull();
        expect(screen.getByText('… installed · … available')).not.toBeNull();
        expect((await screen.findByRole('alert')).textContent).toContain('Catalogue offline');

        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        await waitFor(() => expect(visibleEggNames()).toHaveLength(4));
        expect(screen.queryByRole('alert')).toBeNull();
    });

    test('while one egg installs the others wait, and a failure frees them all', async () => {
        let fail: () => void = () => undefined;
        vi.mocked(importCatalogEgg).mockReturnValueOnce(
            new Promise((_, reject) => {
                fail = () => reject(new Error('Download failed'));
            })
        );
        renderEggs();
        await waitFor(() => expect(visibleEggNames()).toHaveLength(4));
        const install = (name: string) =>
            within(cardFor(name)).getByRole('button', { name: /^Install/ }) as HTMLButtonElement;

        fireEvent.click(install('Rust'));
        await waitFor(() => expect(install('Rust').textContent).toBe('Installing…'));
        expect([install('Rust').disabled, install('Bun').disabled]).toEqual([true, true]);
        expect(install('Bun').textContent).toBe('Install Egg');

        fail();
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Download failed'));
        await waitFor(() => expect([install('Rust').disabled, install('Bun').disabled]).toEqual([false, false]));
        expect(importCatalogEgg).toHaveBeenCalledTimes(1);
    });

    test('a failed deletion keeps the confirmation; cancelling deletes nothing', async () => {
        vi.mocked(deleteInstalledEgg).mockRejectedValueOnce(new Error('Egg in use'));
        renderEggs();
        fireEvent.click(await screen.findByRole('button', { name: 'Delete Paper egg' }));
        const dialog = await screen.findByRole('dialog', { name: 'Delete Paper?' });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete egg' }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Egg in use'));
        expect(screen.queryByRole('dialog')).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(deleteInstalledEgg).toHaveBeenCalledTimes(1);
    });

    test('a sync that cannot download the catalogue again reports it', async () => {
        renderEggs();
        await waitFor(() => expect(visibleEggNames()).toHaveLength(4));
        vi.mocked(fetchEggCatalog).mockRejectedValueOnce(new Error('Index offline'));
        let cleared: () => void = () => undefined;
        vi.mocked(refreshEggCatalog).mockReturnValueOnce(
            new Promise((resolve) => {
                cleared = resolve;
            })
        );

        fireEvent.click(screen.getByRole('button', { name: 'Sync Catalogue' }));
        expect(await screen.findByRole('button', { name: 'Syncing…' })).toHaveProperty('disabled', true);
        cleared();

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Index offline'));
        expect(toast.success).not.toHaveBeenCalled();
        expect(await screen.findByRole('button', { name: 'Sync Catalogue' })).toHaveProperty('disabled', false);
    });

    test('a category the fresh catalogue no longer has falls back to all of them', async () => {
        renderEggs();
        await waitFor(() => expect(visibleEggNames()).toHaveLength(4));
        fireEvent.click(screen.getByRole('button', { name: 'Applications' }));
        vi.mocked(fetchEggCatalog).mockResolvedValue([PAPER, RUST]);

        fireEvent.click(screen.getByRole('button', { name: 'Sync Catalogue' }));

        await waitFor(() => expect(visibleEggNames()).toEqual(['Paper', 'Rust']));
        expect(screen.queryByRole('button', { name: 'Applications' })).toBeNull();
        expect(screen.getByRole('button', { name: 'All (2)' }).getAttribute('aria-pressed')).toBe('true');
    });

    test('an egg without category or description still has a complete card', async () => {
        vi.mocked(fetchEggCatalog).mockResolvedValue([entry('bare', 'Bare', '  ', '')]);
        renderEggs();

        await waitFor(() => expect(visibleEggNames()).toEqual(['Bare']));
        expect(within(cardFor('Bare')).getByText('No description provided.')).not.toBeNull();
        expect(within(screen.getByRole('navigation', { name: 'Egg categories' })).getAllByRole('button')).toHaveLength(
            1
        );
    });
});
