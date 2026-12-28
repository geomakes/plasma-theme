import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { toast } from '@pterodactyl/sdk';
import { DEFAULT_THEME_FORM, EGG_IMAGE_MAX_KILOBYTES, PROVIDER_DEFAULTS } from '../../../editorModel';
import { fetchEggImages, removeEggImage, uploadEggImage, type EggImageData } from '../../../editorApi';
import BrandingSection from '../BrandingSection';
import EggImagesPanel from './EggImagesPanel';

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('../../../editorApi', () => ({
    fetchEggImages: vi.fn(),
    uploadEggImage: vi.fn(),
    removeEggImage: vi.fn(),
}));

const PAPER: EggImageData = {
    id: 1,
    uuid: 'egg-paper',
    name: 'PaperMC',
    tags: ['Minecraft'],
    image: 'https://panel.example/eggs/paper.png',
};

const ARK: EggImageData = {
    id: 2,
    uuid: 'egg-ark',
    name: 'Ark: Survival Evolved',
    tags: ['Source Engine'],
    image: null,
};

const BUNGEE: EggImageData = {
    id: 3,
    uuid: 'egg-bungee',
    name: 'Bungeecord',
    tags: ['Minecraft', 'Proxy'],
    image: null,
};

function renderPanel(search = '') {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    return render(
        <QueryClientProvider client={client}>
            <EggImagesPanel search={search} />
        </QueryClientProvider>
    );
}

function imageFile(name = 'art.png', type = 'image/png', bytes = 64): File {
    return new File([new Uint8Array(bytes)], name, { type });
}

const mockedFetch = vi.mocked(fetchEggImages);

beforeEach(() => {
    vi.clearAllMocks();
    mockedFetch.mockResolvedValue([PAPER, ARK, BUNGEE]);
    vi.mocked(uploadEggImage).mockResolvedValue('https://panel.example/eggs/paper-v2.png');
    vi.mocked(removeEggImage).mockResolvedValue(undefined);
});

afterEach(() => cleanup());

describe('the Egg Images panel', () => {
    test('lists egg cards with image, tags and no-background state; the search box filters by name or tag', async () => {
        renderPanel();

        await waitFor(() => expect(screen.getByText('PaperMC')).not.toBeNull());
        expect(screen.getByText('Auto-saved')).not.toBeNull();
        expect(screen.getByRole('img', { name: 'PaperMC card background' }).getAttribute('src')).toBe(PAPER.image);
        expect(screen.getAllByText('No background').length).toBe(2);
        expect(screen.getByText('Minecraft')).not.toBeNull();
        expect(screen.getByText('Source Engine')).not.toBeNull();
        expect(screen.getByText('Minecraft, Proxy')).not.toBeNull();

        expect(screen.getByRole('button', { name: 'Replace background for PaperMC' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Upload background for Ark: Survival Evolved' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Remove background for PaperMC' })).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Remove background for Ark: Survival Evolved' })).toBeNull();
        expect(screen.getByLabelText('PaperMC background image file')).not.toBeNull();

        const search = screen.getByRole('searchbox', { name: 'Find an egg by name or tag' });
        fireEvent.change(search, { target: { value: 'minecraft' } });
        expect(screen.getByText('PaperMC')).not.toBeNull();
        expect(screen.getByText('Bungeecord')).not.toBeNull();
        expect(screen.queryByText('Ark: Survival Evolved')).toBeNull();

        fireEvent.change(search, { target: { value: 'proxy' } });
        expect(screen.queryByText('PaperMC')).toBeNull();
        expect(screen.getByText('Bungeecord')).not.toBeNull();

        fireEvent.change(search, { target: { value: 'nothing-matches' } });
        expect(screen.getByText('No eggs match “nothing-matches”. Try a name or a tag.')).not.toBeNull();
        expect(screen.queryByRole('list', { name: 'Egg images' })).toBeNull();
    });

    test('still filters by the shell search prop and combines it with the local search box', async () => {
        renderPanel('source');

        await waitFor(() => expect(screen.getByText('Ark: Survival Evolved')).not.toBeNull());
        expect(screen.queryByText('PaperMC')).toBeNull();

        const search = screen.getByRole('searchbox', { name: 'Find an egg by name or tag' });
        fireEvent.change(search, { target: { value: 'minecraft' } });
        expect(screen.queryByText('Ark: Survival Evolved')).toBeNull();
        expect(screen.getByText('No eggs match “source minecraft”. Try a name or a tag.')).not.toBeNull();
    });

    test('uploads a file for an egg, keeps a busy state while it runs and reports success', async () => {
        let finishUpload: () => void = () => undefined;
        vi.mocked(uploadEggImage).mockReturnValueOnce(
            new Promise((resolve) => {
                finishUpload = () => resolve('https://panel.example/eggs/paper-v2.png');
            })
        );
        renderPanel();

        await waitFor(() => expect(screen.getByText('PaperMC')).not.toBeNull());
        const input = screen.getByLabelText('PaperMC background image file');
        const file = imageFile('paper.png', 'image/png');

        fireEvent.change(input, { target: { files: [file] } });

        await waitFor(() => expect(uploadEggImage).toHaveBeenCalledWith(1, file));
        const uploadButton = screen.getByRole('button', { name: 'Replace background for PaperMC' });
        const removeButton = screen.getByRole('button', { name: 'Remove background for PaperMC' });
        expect(uploadButton.hasAttribute('disabled')).toBe(true);
        expect(removeButton.hasAttribute('disabled')).toBe(true);

        finishUpload();
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Background for PaperMC updated.'));
        await waitFor(() => expect(uploadButton.hasAttribute('disabled')).toBe(false));
        await waitFor(() => expect(mockedFetch.mock.calls.length).toBeGreaterThan(1));
    });

    test('rejects an unsupported type or an oversized file before calling the API', async () => {
        renderPanel();

        await waitFor(() => expect(screen.getByText('PaperMC')).not.toBeNull());
        const input = screen.getByLabelText('PaperMC background image file');

        fireEvent.change(input, { target: { files: [imageFile('art.svg', 'image/svg+xml')] } });
        expect((await screen.findByRole('alert')).textContent).toBe('Use a PNG, JPEG, GIF, WebP or AVIF image.');
        expect(uploadEggImage).not.toHaveBeenCalled();

        fireEvent.change(input, {
            target: { files: [imageFile('huge.png', 'image/png', EGG_IMAGE_MAX_KILOBYTES * 1024 + 1)] },
        });
        expect((await screen.findByRole('alert')).textContent).toBe('That image is larger than 2 MB.');
        expect(uploadEggImage).not.toHaveBeenCalled();
    });

    test('reports a failed upload on the card and as a toast', async () => {
        vi.mocked(uploadEggImage).mockRejectedValueOnce(new Error('Upload rejected'));
        renderPanel();

        await waitFor(() => expect(screen.getByText('PaperMC')).not.toBeNull());
        fireEvent.change(screen.getByLabelText('PaperMC background image file'), {
            target: { files: [imageFile()] },
        });

        await waitFor(() => expect(screen.getByRole('alert')).not.toBeNull());
        expect(toast.error).toHaveBeenCalled();
        await waitFor(() =>
            expect(
                screen.getByRole('button', { name: 'Replace background for PaperMC' }).hasAttribute('disabled')
            ).toBe(false)
        );
    });

    test('removes a background after confirming', async () => {
        mockedFetch.mockResolvedValueOnce([PAPER, ARK, BUNGEE]).mockResolvedValue([ARK, BUNGEE]);
        renderPanel();

        await waitFor(() => expect(screen.getByText('PaperMC')).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Remove background for PaperMC' }));

        await waitFor(() => expect(screen.getByText('Remove the background for PaperMC?')).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Remove image' }));

        await waitFor(() => expect(removeEggImage).toHaveBeenCalledWith(1));
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Removed the background for PaperMC.'));
        await waitFor(() => expect(screen.queryByText('PaperMC')).toBeNull());
    });

    test('the Branding Egg Images tab renders this panel and forwards the shell search', async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
            <QueryClientProvider client={client}>
                <BrandingSection
                    provider={{ ...PROVIDER_DEFAULTS }}
                    theme={{ ...DEFAULT_THEME_FORM }}
                    secrets={{
                        billing_api_key: '',
                        billing_api_identifier: '',
                        billing_api_secret: '',
                        captcha_secret_key: '',
                    }}
                    secretConfigured={{
                        billing_api_key: false,
                        billing_api_identifier: false,
                        billing_api_secret: false,
                        captcha_secret_key: false,
                    }}
                    onProvider={vi.fn()}
                    onSecret={vi.fn()}
                    onTheme={vi.fn()}
                    onImage={vi.fn(async () => undefined)}
                    search='source'
                    tab='eggs'
                    onTab={vi.fn()}
                    onPreview={() => undefined}
                />
            </QueryClientProvider>
        );

        await waitFor(() => expect(screen.getByText('Egg Images')).not.toBeNull());
        await waitFor(() => expect(screen.getByText('Ark: Survival Evolved')).not.toBeNull());
        expect(screen.queryByText('PaperMC')).toBeNull();
        expect(screen.getByRole('searchbox', { name: 'Find an egg by name or tag' })).not.toBeNull();
    });

    test('shows loading, empty and error states with retry', async () => {
        let resolveList: (value: readonly EggImageData[]) => void = () => undefined;
        mockedFetch
            .mockReturnValueOnce(
                new Promise((resolve) => {
                    resolveList = resolve;
                })
            )
            .mockRejectedValueOnce(new Error('Backend unavailable'))
            .mockResolvedValueOnce([PAPER]);
        renderPanel();

        expect(screen.getByRole('status', { name: 'Loading eggs' })).not.toBeNull();
        resolveList([]);
        await waitFor(() => expect(screen.getByText('No eggs yet')).not.toBeNull());
        expect(screen.getByText(/Eggs are the server templates defined in the panel/)).not.toBeNull();

        // Remounting gives the error state a clean query, then the retry recovers.
        cleanup();
        renderPanel();
        await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Could not load egg images.'));
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        await waitFor(() => expect(screen.getByText('PaperMC')).not.toBeNull());
        expect(mockedFetch.mock.calls.length).toBeGreaterThanOrEqual(3);
    });

    test('each egg stays busy until its own upload ends', async () => {
        const finish = new Map<number, () => void>();
        vi.mocked(uploadEggImage).mockImplementation(
            (id) => new Promise((resolve) => finish.set(id, () => resolve('/files/new.png')))
        );
        renderPanel();
        await screen.findByText('PaperMC');
        const paper = screen.getByRole('button', { name: 'Replace background for PaperMC' }) as HTMLButtonElement;
        const bungee = screen.getByRole('button', { name: 'Upload background for Bungeecord' }) as HTMLButtonElement;

        for (const name of ['PaperMC', 'Bungeecord']) {
            fireEvent.change(screen.getByLabelText(`${name} background image file`), {
                target: { files: [imageFile()] },
            });
        }
        expect([paper.disabled, bungee.disabled]).toEqual([true, true]);

        finish.get(1)?.();
        await waitFor(() => expect(paper.disabled).toBe(false));
        expect(bungee.disabled).toBe(true);

        finish.get(3)?.();
        await waitFor(() => expect(bungee.disabled).toBe(false));
    });

    test('the button opens the file picker, and closing it without a file does nothing', async () => {
        mockedFetch.mockResolvedValue([{ ...ARK, tags: [] }]);
        renderPanel();
        expect(await screen.findByText('No tags')).not.toBeNull();
        const input = screen.getByLabelText('Ark: Survival Evolved background image file') as HTMLInputElement;
        const opened = vi.spyOn(input, 'click');

        fireEvent.click(screen.getByRole('button', { name: 'Upload background for Ark: Survival Evolved' }));
        expect(opened).toHaveBeenCalledTimes(1);
        fireEvent.change(input, { target: { files: [] } });

        expect(uploadEggImage).not.toHaveBeenCalled();
        expect(screen.queryByRole('alert')).toBeNull();
    });

    test('a valid file clears the message of the refused one', async () => {
        renderPanel();
        await screen.findByText('PaperMC');
        const input = screen.getByLabelText('PaperMC background image file');
        fireEvent.change(input, { target: { files: [imageFile('art.svg', 'image/svg+xml')] } });
        expect(screen.queryByRole('alert')).not.toBeNull();

        fireEvent.change(input, {
            target: { files: [imageFile('max.webp', 'image/webp', EGG_IMAGE_MAX_KILOBYTES * 1024)] },
        });

        expect(screen.queryByRole('alert')).toBeNull();
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Background for PaperMC updated.'));
    });

    test('a failed removal keeps the confirmation; cancelling keeps the image', async () => {
        vi.mocked(removeEggImage).mockRejectedValueOnce(new Error('No removal'));
        renderPanel();
        fireEvent.click(await screen.findByRole('button', { name: 'Remove background for PaperMC' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Remove image' }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No removal'));
        expect(screen.queryByRole('dialog')).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(removeEggImage).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('img', { name: 'PaperMC card background' })).not.toBeNull();
    });
});
