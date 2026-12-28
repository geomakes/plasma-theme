import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import type { FileBrowserValue, FileDialogState } from './FileBrowserContext';
import { FileDialogs } from './FileDialogs';
import { deferred, ENTRIES, managerModel, resolved } from './testSupport';

vi.mock('../i18n', async () => {
    const { useTestT, intlLocale } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group), intlLocale };
});

let rendered: RenderedView | undefined;

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
});

const ignore = () => undefined;

function browserValue(overrides: Partial<FileBrowserValue>): FileBrowserValue {
    return {
        view: 'list',
        setView: ignore,
        query: '',
        setQuery: ignore,
        sort: { key: 'name', direction: 'asc' },
        toggleSort: ignore,
        entries: ENTRIES,
        trashEntries: [],
        trashEnabled: true,
        trash: { open: false, all: [], loading: false, error: null, busy: false, selection: [], autoDeleteHours: 168 },
        dialog: null,
        closeDialog: ignore,
        openTrash: ignore,
        closeTrash: ignore,
        reloadTrash: ignore,
        setTrashSelection: ignore,
        requestNewFolder: ignore,
        requestRename: ignore,
        requestMove: ignore,
        requestChmod: ignore,
        requestDelete: ignore,
        requestTrashDelete: ignore,
        requestEmptyTrash: ignore,
        restore: resolved,
        createFolder: resolved,
        renameEntry: resolved,
        moveEntries: resolved,
        chmodEntries: resolved,
        trashNames: resolved,
        deleteNames: resolved,
        deleteTrashNames: resolved,
        runEntryAction: resolved,
        ...overrides,
    };
}

/** Opens one dialog over a browser whose submissions are the given spies. */
function openDialog(dialog: FileDialogState, overrides: Partial<FileBrowserValue> = {}) {
    const closeDialog = vi.fn();
    const model = managerModel({ entries: ENTRIES, resolve: (name) => `/config/${name}` });
    rendered = renderWithTheme(
        <FileDialogs model={model} browser={browserValue({ dialog, closeDialog, ...overrides })} />
    );

    return { closeDialog, dialog: within(screen.getByRole('dialog')) };
}

interface FormCase {
    readonly state: FileDialogState;
    readonly title: string;
    readonly field: string;
    readonly submit: string;
    readonly method: 'createFolder' | 'renameEntry' | 'moveEntries' | 'chmodEntries';
    readonly value: string;
    readonly sent: readonly unknown[];
    readonly required: string;
    readonly invalid: readonly [value: string, message: string];
    readonly failed: string;
}

const NAME_INVALID = 'A name cannot contain / or \\ and cannot be "." or "..".';
const FORMS: readonly (readonly [string, FormCase])[] = [
    [
        'new folder',
        {
            state: { kind: 'new-folder' },
            title: 'Create folder',
            field: 'Name',
            submit: 'Create',
            method: 'createFolder',
            value: ' worlds ',
            sent: ['worlds'],
            required: 'Enter a name.',
            invalid: ['a/b', NAME_INVALID],
            failed: 'The folder could not be created.',
        },
    ],
    [
        'rename',
        {
            state: { kind: 'rename', name: 'alpha.txt', entryKind: 'file' },
            title: 'Rename alpha.txt',
            field: 'New name',
            submit: 'Rename',
            method: 'renameEntry',
            value: ' omega.txt ',
            sent: ['alpha.txt', 'omega.txt'],
            required: 'Enter a name.',
            invalid: ['..', NAME_INVALID],
            failed: 'The item could not be renamed.',
        },
    ],
    [
        'move',
        {
            state: { kind: 'move', names: ['alpha.txt'] },
            title: 'Move alpha.txt',
            field: 'New name and location',
            submit: 'Move',
            method: 'moveEntries',
            value: ' old/alpha.txt ',
            sent: [['alpha.txt'], 'old/alpha.txt'],
            required: 'Enter a destination.',
            invalid: ['a\\b', 'Enter a relative path using /, without \\ and no longer than 2048 characters.'],
            failed: 'The item could not be moved.',
        },
    ],
    [
        'permissions',
        {
            state: { kind: 'chmod', names: ['alpha.txt'] },
            title: 'Permissions for alpha.txt',
            field: 'Permission mode (octal)',
            submit: 'Update',
            method: 'chmodEntries',
            value: ' 755 ',
            sent: [[{ file: 'alpha.txt', mode: '755' }]],
            required: 'Enter a permission mode.',
            invalid: ['899', 'Use three or four octal digits, such as 0644.'],
            failed: 'The permissions could not be updated.',
        },
    ],
];

test('renders nothing while no dialog is open', () => {
    rendered = renderWithTheme(<FileDialogs model={managerModel()} browser={browserValue({ dialog: null })} />);

    expect(screen.queryByRole('dialog')).toBeNull();
});

describe.each(FORMS)('the %s form', (_name, form) => {
    test('names the task, focuses its field and closes from Cancel and Escape', async () => {
        const { dialog, closeDialog } = openDialog(form.state);

        expect(dialog.getByText(form.title)).not.toBeNull();
        await waitFor(() => expect(document.activeElement).toBe(dialog.getByLabelText(form.field)));

        fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
        expect(closeDialog).toHaveBeenCalledTimes(1);

        fireEvent.keyDown(dialog.getByLabelText(form.field), { key: 'Escape' });
        expect(closeDialog).toHaveBeenCalledTimes(2);
    });

    test('explains a missing and an invalid value on the field, without sending anything', () => {
        const send = vi.fn(resolved);
        const { dialog } = openDialog(form.state, { [form.method]: send });
        const field = dialog.getByLabelText(form.field);

        for (const [value, message] of [['  ', form.required], form.invalid] as const) {
            fireEvent.change(field, { target: { value } });
            // Editing clears the previous problem.
            expect(dialog.queryByRole('alert')).toBeNull();
            expect(field.getAttribute('aria-invalid')).toBe('false');

            fireEvent.click(dialog.getByRole('button', { name: form.submit }));
            const alert = dialog.getByRole('alert');
            expect(alert.textContent).toBe(message);
            expect(field.getAttribute('aria-invalid')).toBe('true');
            expect(field.getAttribute('aria-describedby')).toBe(alert.id);
        }
        expect(send).not.toHaveBeenCalled();
    });

    test('sends the trimmed value once, locks while it runs and recovers from a failure', async () => {
        const first = deferred();
        const send = vi.fn().mockReturnValueOnce(first.promise).mockRejectedValueOnce('no reason');
        const { dialog, closeDialog } = openDialog(form.state, { [form.method]: send });
        const field = dialog.getByLabelText(form.field);
        const formElement = field.closest('form');
        if (formElement === null) throw new Error('The field is outside a form');
        const submit = dialog.getByRole('button', { name: form.submit });

        fireEvent.change(field, { target: { value: form.value } });
        fireEvent.click(submit);

        expect(send).toHaveBeenCalledExactlyOnceWith(...form.sent);
        expect(submit.getAttribute('aria-busy')).toBe('true');
        for (const control of [field, submit, dialog.getByRole('button', { name: 'Cancel' })]) {
            expect(control).toHaveProperty('disabled', true);
        }
        fireEvent.submit(formElement);
        fireEvent.keyDown(formElement, { key: 'Escape' });
        expect(send).toHaveBeenCalledTimes(1);
        expect(closeDialog).not.toHaveBeenCalled();

        await act(async () => first.reject(new Error('The disk is full.')));
        expect(dialog.getByRole('alert').textContent).toBe('The disk is full.');
        expect(field).toHaveProperty('value', form.value);
        expect(submit).toHaveProperty('disabled', false);

        // A failure without a message still says what went wrong.
        await act(async () => fireEvent.click(submit));
        expect(send).toHaveBeenCalledTimes(2);
        expect(dialog.getByRole('alert').textContent).toBe(form.failed);
    });
});

describe('form details', () => {
    test('previews where the folder goes only while its name is valid', () => {
        const { dialog } = openDialog({ kind: 'new-folder' });
        const field = dialog.getByLabelText('Name');
        expect(dialog.queryByText(/It will be created at/)).toBeNull();

        fireEvent.change(field, { target: { value: ' worlds ' } });
        expect(dialog.getByText('/home/container/config/worlds')).not.toBeNull();

        fireEvent.change(field, { target: { value: '..' } });
        expect(dialog.queryByText(/It will be created at/)).toBeNull();
    });

    test('hides the move preview for a path the panel refuses', () => {
        const { dialog } = openDialog({ kind: 'move', names: ['alpha.txt'] });
        expect(dialog.getByText('/home/container/config/alpha.txt')).not.toBeNull();

        fireEvent.change(dialog.getByLabelText('New name and location'), { target: { value: 'a\\b' } });

        expect(dialog.queryByText(/New location:/)).toBeNull();
    });

    test.each([
        ['Rename', 'renameEntry', { kind: 'rename', name: 'alpha.txt', entryKind: 'file' }],
        ['Move', 'moveEntries', { kind: 'move', names: ['alpha.txt'] }],
    ] as const)('%s with the current value closes without a request', (submit, method, state) => {
        const send = vi.fn(resolved);
        const { dialog, closeDialog } = openDialog(state, { [method]: send });

        fireEvent.click(dialog.getByRole('button', { name: submit }));

        expect(closeDialog).toHaveBeenCalledOnce();
        expect(send).not.toHaveBeenCalled();
    });

    test.each([
        ['New name', { kind: 'rename', name: 'alpha.txt', entryKind: 'file' }, 'alpha.txt'],
        ['New name and location', { kind: 'move', names: ['alpha.txt'] }, 'alpha.txt'],
        ['Permission mode (octal)', { kind: 'chmod', names: ['alpha.txt'] }, '0644'],
    ] as const)('selects the current value of "%s" on focus, ready to be replaced', async (label, state, value) => {
        const { dialog } = openDialog(state);
        const field = dialog.getByLabelText<HTMLInputElement>(label);

        await waitFor(() => expect(document.activeElement).toBe(field));
        expect(field.value).toBe(value);
        expect([field.selectionStart, field.selectionEnd]).toEqual([0, value.length]);
    });

    test('the mode starts empty for an entry the listing no longer holds', () => {
        const { dialog } = openDialog({ kind: 'chmod', names: ['gone.txt'] });

        expect(dialog.getByLabelText('Permission mode (octal)')).toHaveProperty('value', '');
        expect(dialog.queryByText(/Current mode/)).toBeNull();
    });
});

const MANY = Array.from({ length: 17 }, (_item, index) => `file-${index + 1}.log`);

describe('confirmations', () => {
    test('moving several items to the trash counts them and lists the first fifteen', async () => {
        const trashNames = vi.fn(resolved);
        const { dialog } = openDialog({ kind: 'trash', names: MANY }, { trashNames });

        expect(dialog.getByText('17 items will be moved to the trash. You can restore them later.')).not.toBeNull();
        expect(dialog.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
            ...MANY.slice(0, 15),
            'and 2 more',
        ]);
        expect(dialog.queryByRole('textbox')).toBeNull();

        await act(async () => fireEvent.click(dialog.getByRole('button', { name: 'Move to trash' })));
        expect(trashNames).toHaveBeenCalledExactlyOnceWith(MANY);
    });

    test.each([
        [
            'delete',
            ['alpha.txt'],
            'alpha.txt',
            'alpha.txt will be deleted permanently. This cannot be undone.',
            'Delete permanently',
        ],
        [
            'delete',
            ['a', 'b'],
            'DELETE',
            '2 items will be deleted permanently. This cannot be undone.',
            'Delete permanently',
        ],
        [
            'trash-delete',
            ['alpha.txt'],
            'alpha.txt',
            'alpha.txt will be deleted permanently. This cannot be undone.',
            'Delete permanently',
        ],
        [
            'trash-delete',
            ['a', 'b'],
            'DELETE',
            '2 items will be deleted permanently. This cannot be undone.',
            'Delete permanently',
        ],
        [
            'empty-trash',
            ['alpha.txt'],
            'DELETE',
            'All 1 items in the trash will be deleted permanently. This cannot be undone.',
            'Empty the trash',
        ],
    ] as const)('%s of %o runs only after typing %s', async (kind, names, token, description, action) => {
        const deleteNames = vi.fn(resolved);
        const deleteTrashNames = vi.fn(resolved);
        const { dialog } = openDialog({ kind, names }, { deleteNames, deleteTrashNames });
        const confirm = dialog.getByRole('button', { name: action });
        const field = dialog.getByLabelText(`Type ${token} to confirm.`);

        expect(dialog.getByText(description)).not.toBeNull();
        expect(dialog.getAllByRole('listitem').map((item) => item.textContent)).toEqual([...names]);
        fireEvent.change(field, { target: { value: token.slice(0, -1) } });
        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.change(field, { target: { value: token } });
        await act(async () => fireEvent.click(confirm));

        if (kind === 'delete') {
            expect(deleteNames).toHaveBeenCalledExactlyOnceWith(names);
            expect(deleteTrashNames).not.toHaveBeenCalled();
        } else {
            expect(deleteTrashNames).toHaveBeenCalledExactlyOnceWith(names, kind === 'empty-trash');
            expect(deleteNames).not.toHaveBeenCalled();
        }
    });

    test('locks while the action runs and keeps a failure visible for another try', async () => {
        const first = deferred();
        const second = deferred();
        const trashNames = vi
            .fn()
            .mockReturnValueOnce(first.promise)
            .mockRejectedValueOnce('no reason')
            .mockReturnValueOnce(second.promise);
        const { dialog, closeDialog } = openDialog({ kind: 'trash', names: ['alpha.txt'] }, { trashNames });
        const confirm = dialog.getByRole('button', { name: /Move to trash/ });

        fireEvent.click(confirm);
        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.keyDown(confirm, { key: 'Escape' });
        expect(closeDialog).not.toHaveBeenCalled();

        await act(async () => first.reject(new Error('Wings is unreachable.')));
        expect(dialog.getByRole('alert').textContent).toBe('Wings is unreachable.');
        expect(confirm).toHaveProperty('disabled', false);

        await act(async () => fireEvent.click(confirm));
        expect(dialog.getByRole('alert').textContent).toBe('The action could not be completed.');

        fireEvent.click(confirm);
        expect(dialog.queryByRole('alert')).toBeNull();
        await act(async () => second.resolve());
        expect(confirm).toHaveProperty('disabled', false);

        fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
        expect(closeDialog).toHaveBeenCalledOnce();
    });
});
