import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { FolderDialog, type FolderDialogProps } from './FolderDialog';
import type { ServerFolder } from './folderTree';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const api = vi.hoisted(() => ({ createFolder: vi.fn(), updateFolder: vi.fn() }));

vi.mock('./dashboardApi', () => api);

const SMP: ServerFolder = {
    id: 7,
    parent_id: 3,
    name: 'SMP',
    slug: 'smp',
    color: '#50fa7b',
    sort_order: 0,
    children: [],
    servers: [],
    server_count: 0,
};

let rendered: RenderedView | undefined;

beforeEach(() => {
    api.createFolder.mockReset().mockResolvedValue(SMP);
    api.updateFolder.mockReset().mockResolvedValue(SMP);
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
});

function openDialog(props: Partial<FolderDialogProps> = {}) {
    const onClose = vi.fn();
    const onSaved = vi.fn();
    rendered = renderWithTheme(
        <FolderDialog open mode='create' parentId={null} folder={null} onClose={onClose} onSaved={onSaved} {...props} />
    );
    const dialog = screen.getByRole('dialog');

    return {
        onClose,
        onSaved,
        dialog,
        name: within(dialog).getByLabelText<HTMLInputElement>('Name'),
        slug: within(dialog).getByLabelText<HTMLInputElement>('Link name'),
        press: (label: string) => fireEvent.click(within(dialog).getByRole('button', { name: label })),
        type: (input: HTMLInputElement, value: string) => fireEvent.change(input, { target: { value } }),
    };
}

/** The panel's 422 envelope: one entry per field, named in `meta.source_field`. */
function validationFailure(fields: Readonly<Record<string, string>>): Error {
    return Object.assign(new Error('Unprocessable'), {
        response: {
            status: 422,
            data: {
                errors: Object.entries(fields).map(([field, detail]) => ({ detail, meta: { source_field: field } })),
            },
        },
    });
}

describe('creating a folder', () => {
    test('sends the trimmed name, the slugified link name, the picked colour and the parent', async () => {
        const { type, name, slug, press, onSaved, dialog } = openDialog({ parentId: 3 });
        expect(within(dialog).getByText('New folder')).not.toBeNull();

        type(name, '  Mini Games ');
        type(slug, ' Mini  Games! ');
        press('Colour #ff5555');
        expect(within(dialog).getByRole('button', { name: 'Colour #ff5555' }).getAttribute('aria-pressed')).toBe(
            'true'
        );
        expect(within(dialog).getByRole('button', { name: 'Colour #bd93f9' }).getAttribute('aria-pressed')).toBe(
            'false'
        );
        press('Create folder');

        await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith('Folder “Mini Games” created.'));
        expect(api.createFolder).toHaveBeenCalledExactlyOnceWith({
            name: 'Mini Games',
            slug: 'mini-games',
            color: '#ff5555',
            parent_id: 3,
        });
        expect(api.updateFolder).not.toHaveBeenCalled();
    });

    test('offers only the palette, with no custom colour', () => {
        const { dialog } = openDialog();

        expect(within(dialog).getAllByRole('button', { name: /^Colour #/ })).toHaveLength(10);
        expect(within(dialog).queryByLabelText('Custom folder colour')).toBeNull();
    });

    test('asks for a name before sending anything, and forgets the complaint once it is valid', async () => {
        const { type, name, press, onSaved, dialog } = openDialog();
        expect(name.getAttribute('aria-invalid')).toBe('false');

        type(name, '   ');
        press('Create folder');

        expect(within(dialog).getByRole('alert').textContent).toBe('Enter a folder name.');
        expect(name.getAttribute('aria-invalid')).toBe('true');
        expect(document.getElementById(name.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
            'Enter a folder name.'
        );
        expect(api.createFolder).not.toHaveBeenCalled();

        type(name, 'Valid');
        press('Create folder');
        await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
        expect(within(dialog).queryByRole('alert')).toBeNull();
        expect(name.getAttribute('aria-invalid')).toBe('false');
    });
});

describe('editing a folder', () => {
    test('starts from the folder and sends the custom colour without moving it to another parent', async () => {
        const { type, name, slug, press, onSaved, dialog } = openDialog({ mode: 'edit', folder: SMP, parentId: 3 });
        const custom = within(dialog).getByLabelText<HTMLInputElement>('Custom folder colour');

        expect(within(dialog).getByText('Edit folder')).not.toBeNull();
        expect([name.value, slug.value, custom.value]).toEqual(['SMP', 'smp', '#50fa7b']);

        type(slug, '');
        type(custom, '#123456');
        press('Save');

        await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith('Folder “SMP” updated.'));
        expect(api.updateFolder).toHaveBeenCalledExactlyOnceWith(7, { name: 'SMP', slug: null, color: '#123456' });
        expect(api.createFolder).not.toHaveBeenCalled();
    });

    test('keeps a non-empty link name and marks its swatch whatever the case of the stored colour', async () => {
        const { press, onSaved, dialog } = openDialog({ mode: 'edit', folder: { ...SMP, color: '#50FA7B' } });

        expect(within(dialog).getByRole('button', { name: 'Colour #50fa7b' }).getAttribute('aria-pressed')).toBe(
            'true'
        );
        press('Save');

        await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
        expect(api.updateFolder).toHaveBeenCalledWith(7, { name: 'SMP', slug: 'smp', color: '#50FA7B' });
    });

    test('shows the default colour when the stored one is not a six-digit hex', () => {
        const { dialog } = openDialog({ mode: 'edit', folder: { ...SMP, slug: null, color: 'tomato' } });

        expect(within(dialog).getByLabelText<HTMLInputElement>('Custom folder colour').value).toBe('#bd93f9');
        expect(within(dialog).getByLabelText<HTMLInputElement>('Link name').value).toBe('');
    });
});

describe('a refused folder', () => {
    test('shows each field message beside its input and all of them in the summary', async () => {
        api.createFolder.mockRejectedValueOnce(validationFailure({ name: 'Name is taken.', slug: 'Slug is taken.' }));
        const { type, name, slug, press, onSaved, dialog } = openDialog();
        expect(slug.getAttribute('aria-invalid')).toBe('false');
        type(name, 'SMP');
        press('Create folder');

        expect((await within(dialog).findByRole('alert')).textContent).toBe('Name is taken. Slug is taken.');
        expect(name.getAttribute('aria-invalid')).toBe('true');
        expect(slug.getAttribute('aria-invalid')).toBe('true');
        const slugNotes = (slug.getAttribute('aria-describedby') ?? '')
            .split(' ')
            .map((id) => document.getElementById(id)?.textContent);
        expect(slugNotes).toEqual(['Optional short name for links; leave empty to derive nothing.', 'Slug is taken.']);
        expect(onSaved).not.toHaveBeenCalled();
    });

    test('shows the reason of any other failure without blaming a field', async () => {
        api.createFolder.mockRejectedValueOnce(new Error('Panel is offline'));
        const { type, name, press, dialog } = openDialog();
        type(name, 'SMP');
        press('Create folder');

        expect((await within(dialog).findByRole('alert')).textContent).toBe('Panel is offline');
        expect(name.getAttribute('aria-invalid')).toBe('false');
        expect(name.value).toBe('SMP');
    });
});

describe('closing the dialog', () => {
    test('Cancel closes it, but not while the folder is being saved', async () => {
        let finish: (folder: ServerFolder) => void = () => undefined;
        api.createFolder.mockReturnValueOnce(new Promise<ServerFolder>((resolve) => (finish = resolve)));
        const { type, name, press, onClose, onSaved, dialog } = openDialog();

        press('Cancel');
        expect(onClose).toHaveBeenCalledOnce();

        type(name, 'SMP');
        press('Create folder');
        await waitFor(() => expect(name.disabled).toBe(true));
        fireEvent.keyDown(dialog, { key: 'Escape' });
        press('Cancel');
        expect(onClose).toHaveBeenCalledOnce();

        finish(SMP);
        await waitFor(() => expect(name.disabled).toBe(false));
        expect(onSaved).toHaveBeenCalledOnce();
    });

    test('reopening for another folder drops the text and errors of the previous one', () => {
        function Reopening() {
            const [folder, setFolder] = useState<ServerFolder | null>(null);
            const [open, setOpen] = useState(true);

            return (
                <>
                    <button
                        type='button'
                        onClick={() => {
                            setFolder(SMP);
                            setOpen(true);
                        }}
                    >
                        Edit SMP
                    </button>
                    <FolderDialog
                        open={open}
                        mode={folder === null ? 'create' : 'edit'}
                        parentId={null}
                        folder={folder}
                        onClose={() => setOpen(false)}
                        onSaved={vi.fn()}
                    />
                </>
            );
        }
        rendered = renderWithTheme(<Reopening />);
        const edit = screen.getByRole('button', { name: 'Edit SMP', hidden: true });
        fireEvent.click(screen.getByRole('button', { name: 'Create folder' }));
        expect(screen.getByRole('alert').textContent).toBe('Enter a folder name.');

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        fireEvent.click(edit);

        expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('SMP');
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
