import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { toast } from '@pterodactyl/sdk';
import {
    fetchLoginGallery,
    removeLoginGalleryImage,
    renameLoginGalleryImage,
    uploadLoginGalleryImage,
    type GalleryImageData,
} from '../../../editorApi';
import LoginGalleryPanel from './LoginGalleryPanel';

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('../../../editorApi', () => ({
    fetchLoginGallery: vi.fn(),
    uploadLoginGalleryImage: vi.fn(),
    removeLoginGalleryImage: vi.fn(),
    renameLoginGalleryImage: vi.fn(),
}));

const FIRST: GalleryImageData = {
    id: '1766793600000-a1b2c3',
    image: '/extension-files/plasma-theme/one.png',
    caption: 'Minecraft',
};
const SECOND: GalleryImageData = {
    id: '1766793601000-d4e5f6',
    image: '/extension-files/plasma-theme/two.webp',
    caption: '',
};

const mockedFetch = vi.mocked(fetchLoginGallery);

function renderPanel(props: { background?: string; singleImage?: string | null } = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    return render(
        <QueryClientProvider client={client}>
            <LoginGalleryPanel background={props.background ?? 'image'} singleImage={props.singleImage ?? null} />
        </QueryClientProvider>
    );
}

function picture(name = 'art.png', type = 'image/png', bytes = 64): File {
    return new File([new Uint8Array(bytes)], name, { type });
}

const dropzone = () => screen.getByLabelText<HTMLInputElement>('Add sign-in gallery images');

beforeEach(() => {
    vi.clearAllMocks();
    mockedFetch.mockResolvedValue({ images: [FIRST, SECOND], max: 24 });
    vi.mocked(uploadLoginGalleryImage).mockResolvedValue(FIRST);
    vi.mocked(removeLoginGalleryImage).mockResolvedValue(undefined);
    vi.mocked(renameLoginGalleryImage).mockImplementation(async (id, caption) => ({
        id,
        image: FIRST.image,
        caption,
    }));
});

afterEach(() => cleanup());

describe('the Login Art Gallery panel', () => {
    test('lists the uploaded pictures with their remove buttons and the free slots', async () => {
        renderPanel();

        await waitFor(() => expect(screen.getByRole('list', { name: 'Sign-in gallery images' })).not.toBeNull());
        expect(screen.getByText('Auto-saved')).not.toBeNull();
        expect(screen.getAllByRole('img').map((image) => image.getAttribute('src'))).toEqual([
            FIRST.image,
            SECOND.image,
        ]);
        expect(screen.getByRole('img', { name: 'Gallery picture 1' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Remove gallery picture 2' })).not.toBeNull();
        expect(screen.getByText(/22 of 24 slots free/)).not.toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
    });

    test('uploads every chosen picture in order and reports the result once', async () => {
        renderPanel();
        await waitFor(() => expect(screen.getByRole('list', { name: 'Sign-in gallery images' })).not.toBeNull());
        const [one, two] = [picture('one.png'), picture('two.webp', 'image/webp')];

        fireEvent.change(dropzone(), { target: { files: [one, two] } });

        await waitFor(() => expect(uploadLoginGalleryImage).toHaveBeenCalledTimes(2));
        expect(vi.mocked(uploadLoginGalleryImage).mock.calls.map(([file]) => file.name)).toEqual([
            'one.png',
            'two.webp',
        ]);
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Added 2 pictures.'));
        await waitFor(() => expect(mockedFetch.mock.calls.length).toBeGreaterThan(1));
    });

    test('turns down what is not a picture, and uploads the rest', async () => {
        renderPanel();
        await waitFor(() => expect(screen.getByRole('list', { name: 'Sign-in gallery images' })).not.toBeNull());

        fireEvent.change(dropzone(), {
            target: { files: [new File(['x'], 'notes.pdf', { type: 'application/pdf' }), picture('ok.png')] },
        });

        expect((await screen.findByRole('alert')).textContent).toBe('“notes.pdf” is not an image.');
        await waitFor(() => expect(uploadLoginGalleryImage).toHaveBeenCalledTimes(1));
        expect(vi.mocked(uploadLoginGalleryImage).mock.calls[0]?.[0].name).toBe('ok.png');
    });

    test('names the picture a failed upload belongs to and keeps the others', async () => {
        vi.mocked(uploadLoginGalleryImage).mockRejectedValueOnce(new Error('Upload rejected')).mockResolvedValue(FIRST);
        renderPanel();
        await waitFor(() => expect(screen.getByRole('list', { name: 'Sign-in gallery images' })).not.toBeNull());

        fireEvent.change(dropzone(), { target: { files: [picture('broken.png'), picture('fine.png')] } });

        await waitFor(() =>
            expect(screen.getByRole('alert').textContent).toBe('“broken.png” was not uploaded. Upload rejected')
        );
        expect(toast.success).toHaveBeenCalledWith('Added one picture to the sign-in gallery.');
        expect(toast.error).toHaveBeenCalledWith('“broken.png” was not uploaded. Upload rejected');
    });

    test('stops at the maximum: the picker is closed and the extra files are named', async () => {
        const full = Array.from({ length: 4 }, (_, index) => ({
            id: `176679360000${index}-a1b2c${index}`,
            image: `/extension-files/plasma-theme/${index}.png`,
            caption: '',
        }));
        mockedFetch.mockResolvedValue({ images: full, max: 4 });
        renderPanel();

        await waitFor(() => expect(screen.getByText('The gallery holds 4 pictures')).not.toBeNull());
        expect(dropzone().disabled).toBe(true);
        expect(screen.getByText('Remove one to add another.')).not.toBeNull();

        fireEvent.drop(screen.getByText('The gallery holds 4 pictures').closest('label') as HTMLElement, {
            dataTransfer: { files: [picture('extra.png')] },
        });

        expect(uploadLoginGalleryImage).not.toHaveBeenCalled();
    });

    test('pictures dropped on the box are uploaded, and dropping anything else only says so', async () => {
        renderPanel();
        await waitFor(() => expect(screen.getByRole('list', { name: 'Sign-in gallery images' })).not.toBeNull());
        const box = screen.getByText('Drop images or click to upload').closest('label') as HTMLElement;

        fireEvent.dragOver(box);
        expect(box.className).toContain('border-light-primary dark:border-dark-primary');
        fireEvent.dragLeave(box);
        expect(box.className).not.toContain('border-light-primary dark:border-dark-primary');

        fireEvent.drop(box, { dataTransfer: { files: [new File(['x'], 'readme.txt', { type: 'text/plain' })] } });
        expect((await screen.findByRole('alert')).textContent).toBe('“readme.txt” is not an image.');
        expect(uploadLoginGalleryImage).not.toHaveBeenCalled();

        fireEvent.drop(box, { dataTransfer: { files: [picture('dropped.png')] } });
        await waitFor(() => expect(uploadLoginGalleryImage).toHaveBeenCalledTimes(1));
        expect(vi.mocked(uploadLoginGalleryImage).mock.calls[0]?.[0].name).toBe('dropped.png');
    });

    test('removes a picture after confirming', async () => {
        mockedFetch
            .mockResolvedValueOnce({ images: [FIRST, SECOND], max: 24 })
            .mockResolvedValue({ images: [SECOND], max: 24 });
        renderPanel();

        await waitFor(() => expect(screen.getByRole('button', { name: 'Remove gallery picture 1' })).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Remove gallery picture 1' }));

        await waitFor(() => expect(screen.getByText('Remove gallery picture 1?')).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Remove picture' }));

        await waitFor(() => expect(removeLoginGalleryImage).toHaveBeenCalledWith(FIRST.id));
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Picture removed from the sign-in gallery.'));
        await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(1));
    });

    test('a removal that fails is reported and the picture stays', async () => {
        vi.mocked(removeLoginGalleryImage).mockRejectedValueOnce(new Error('Removal rejected'));
        renderPanel();

        await waitFor(() => expect(screen.getByRole('button', { name: 'Remove gallery picture 1' })).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Remove gallery picture 1' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Remove picture' }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Removal rejected'));
        // The dialog is modal, so the gallery behind it is counted in the DOM, not by role.
        expect(document.querySelectorAll('[data-plasma-gallery-image]')).toHaveLength(2);

        // The dialog stays open on a failure; cancelling it leaves the gallery as it was.
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByText('Remove gallery picture 1?')).toBeNull());
        expect(removeLoginGalleryImage).toHaveBeenCalledTimes(1);
    });

    test('shows the stored name over the card and saves a new one when the field is left', async () => {
        renderPanel();

        const field = await screen.findByLabelText<HTMLInputElement>('Name of gallery picture 1');
        expect(field.value).toBe('Minecraft');
        expect(field.maxLength).toBe(48);
        expect(screen.getByText('Minecraft')).not.toBeNull();
        expect(screen.getByLabelText<HTMLInputElement>('Name of gallery picture 2').value).toBe('');

        fireEvent.change(field, { target: { value: '  Palworld  ' } });
        expect(renameLoginGalleryImage).not.toHaveBeenCalled();
        fireEvent.blur(field);

        await waitFor(() => expect(renameLoginGalleryImage).toHaveBeenCalledExactlyOnceWith(FIRST.id, 'Palworld'));
        await waitFor(() =>
            expect(screen.getByLabelText<HTMLInputElement>('Name of gallery picture 1').value).toBe('Palworld')
        );
        expect(screen.getByText('Palworld')).not.toBeNull();
    });

    test('leaving a name as it was asks the panel for nothing, and Escape puts it back', async () => {
        renderPanel();

        const field = await screen.findByLabelText<HTMLInputElement>('Name of gallery picture 1');
        fireEvent.blur(field);
        fireEvent.change(field, { target: { value: 'Minecraft' } });
        fireEvent.blur(field);
        expect(renameLoginGalleryImage).not.toHaveBeenCalled();

        fireEvent.change(field, { target: { value: 'Typed by mistake' } });
        fireEvent.keyDown(field, { key: 'Escape' });
        await waitFor(() =>
            expect(screen.getByLabelText<HTMLInputElement>('Name of gallery picture 1').value).toBe('Minecraft')
        );
        expect(renameLoginGalleryImage).not.toHaveBeenCalled();
    });

    test('a name the panel refuses is reported, and the field goes back to what is stored', async () => {
        vi.mocked(renameLoginGalleryImage).mockRejectedValueOnce(new Error('Caption rejected'));
        renderPanel();

        const field = await screen.findByLabelText<HTMLInputElement>('Name of gallery picture 1');
        field.focus();
        fireEvent.change(field, { target: { value: 'Rust' } });
        fireEvent.keyDown(field, { key: 'Enter' });

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Caption rejected'));
        await waitFor(() =>
            expect(screen.getByLabelText<HTMLInputElement>('Name of gallery picture 1').value).toBe('Minecraft')
        );
    });

    test('a name the panel shortened is shown as the panel stored it', async () => {
        vi.mocked(renameLoginGalleryImage).mockResolvedValueOnce({ ...FIRST, caption: 'Shortened' });
        renderPanel();

        const field = await screen.findByLabelText<HTMLInputElement>('Name of gallery picture 1');
        fireEvent.change(field, { target: { value: 'Shortened by the panel because it was long' } });
        fireEvent.blur(field);

        await waitFor(() =>
            expect(screen.getByLabelText<HTMLInputElement>('Name of gallery picture 1').value).toBe('Shortened')
        );
    });

    test('shows the loading, empty and error states, and loads again on request', async () => {
        let resolveList: (value: { images: readonly GalleryImageData[]; max: number }) => void = () => undefined;
        mockedFetch
            .mockReturnValueOnce(
                new Promise((resolve) => {
                    resolveList = resolve;
                })
            )
            .mockRejectedValueOnce(new Error('Backend unavailable'))
            .mockResolvedValueOnce({ images: [FIRST], max: 24 });
        renderPanel();

        expect(screen.getByRole('status', { name: 'Loading the sign-in gallery' })).not.toBeNull();
        resolveList({ images: [], max: 24 });
        await waitFor(() => expect(screen.getByText('No gallery art yet')).not.toBeNull());

        cleanup();
        renderPanel();
        await waitFor(() => expect(screen.getByText('Could not load the sign-in gallery.')).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
        await waitFor(() => expect(screen.getByRole('list', { name: 'Sign-in gallery images' })).not.toBeNull());
    });

    test('says when the sign-in panel is not showing the gallery', async () => {
        renderPanel({ background: 'gradient' });
        await waitFor(() => expect(screen.getByRole('status')).not.toBeNull());
        expect(screen.getByRole('status').textContent).toContain('set to Gradient');

        cleanup();
        renderPanel({ singleImage: '/extension-files/plasma-theme/panel.png' });
        await waitFor(() => expect(screen.getByRole('status')).not.toBeNull());
        expect(screen.getByRole('status').textContent).toContain('replaces the gallery');
    });
});
