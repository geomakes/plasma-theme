import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { bytesToString } from '@pterodactyl/sdk';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import { defineTheme, type BackupListModel, type BackupSummary } from '@pterodactyl/sdk/theme';
import { backupsViews } from './index';
import { resetTestLocale } from '../activity/testI18n';
import { deferred } from '../activity/testSupport';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('../activity/testI18n');
    return { useT: (group: string) => useTestT(group) };
});

/** The polling has its own spec; here only the announcement of a requested backup matters. */
const expectBackup = vi.hoisted(() => vi.fn());

vi.mock('./useLiveBackups', () => ({ useLiveBackups: () => expectBackup }));

const themes = [defineTheme({ views: backupsViews })];
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
    expectBackup.mockClear();
});

const GiB = 1024 ** 3;

const backup = (overrides: Partial<BackupSummary> = {}): BackupSummary => ({
    uuid: 'b-ready',
    name: 'Weekly world snapshot',
    checksum: 'sha1:3f786850e387550fdab836ed7e6dc881de23001b',
    bytes: 2 * GiB,
    createdAt: '2026-10-11T04:00:00Z',
    completedAt: '2026-10-11T04:06:40Z',
    successful: true,
    locked: false,
    ...overrides,
});

const lockedBackup = backup({
    uuid: 'b-locked',
    name: 'Locked nightly',
    checksum: 'sha1:0000000000000000000000000000000000000000',
    locked: true,
});
const inProgress = backup({
    uuid: 'b-progress',
    name: 'Nightly backup',
    checksum: null,
    bytes: 0,
    completedAt: null,
});
const failed = backup({
    uuid: 'b-failed',
    name: 'Plugin test',
    checksum: null,
    bytes: 0,
    successful: false,
});

function backupsModel(overrides: Partial<BackupListModel> = {}): BackupListModel {
    const list = [backup(), lockedBackup, inProgress, failed];

    return {
        backups: list,
        pagination: { page: 1, perPage: 20, total: list.length, count: list.length },
        limit: 5,
        count: 3,
        permissions: { create: true, download: true, restore: true, delete: true },
        pending: { download: false, remove: false, restore: false, lock: false },
        validateName: (name) => (name.length <= 191 ? undefined : 'invalid'),
        actions: {
            setPage: vi.fn(),
            create: vi.fn(async () => true),
            download: vi.fn(async () => undefined),
            remove: vi.fn(async () => true),
            restore: vi.fn(async () => true),
            toggleLock: vi.fn(async () => true),
        },
        ...overrides,
    };
}

describe('server.backups', () => {
    test('renders names, sizes, checksums, timestamps and states from the model', () => {
        rendered = renderView('server.backups', { themes, model: backupsModel() });

        expect(screen.getByRole('heading', { level: 1, name: 'Backups' })).not.toBeNull();
        expect(screen.getByText('3 of 5')).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Weekly world snapshot' })).not.toBeNull();
        expect(screen.getAllByText(bytesToString(2 * GiB)).length).toBeGreaterThan(0);
        expect(screen.getByText('sha1:3f786850e387550fdab836ed7e6dc881de23001b')).not.toBeNull();
        expect(screen.getAllByText('Completed')).toHaveLength(2);
        expect(screen.getByText('Failed')).not.toBeNull();
        expect(screen.getByText('In progress')).not.toBeNull();
        expect(screen.getAllByText('No checksum yet')).toHaveLength(2);
        expect(rendered.container.querySelectorAll('time[datetime]')).toHaveLength(4);
        expect(screen.getByRole('button', { name: 'Create backup' })).not.toBeNull();
    });

    test('defaults the new backup lock to off, as native does', async () => {
        const create = vi.fn(async () => true);
        rendered = renderView('server.backups', {
            themes,
            model: backupsModel({ actions: { ...backupsModel().actions, create } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Create backup' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByRole('checkbox', { name: /Lock against automatic deletion/ })).toHaveProperty(
            'checked',
            false
        );

        fireEvent.change(within(dialog).getByLabelText('Backup name'), {
            target: { value: 'Before the 1.21 upgrade' },
        });
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Start backup' }));
        });

        await waitFor(() =>
            expect(create).toHaveBeenCalledWith({
                name: 'Before the 1.21 upgrade',
                ignored: 'node_modules\ncache\nlogs/latest.log',
                isLocked: false,
            })
        );
    });

    test('creates a backup with the name, ignored files and the explicit lock choice', async () => {
        const create = vi.fn(async () => true);
        rendered = renderView('server.backups', {
            themes,
            model: backupsModel({ actions: { ...backupsModel().actions, create } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Create backup' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByLabelText('Backup name'), {
            target: { value: 'Before the 1.21 upgrade' },
        });
        fireEvent.change(within(dialog).getByLabelText('Ignored files (optional)'), {
            target: { value: 'logs/*\ncache/*' },
        });
        const lock = within(dialog).getByRole('checkbox', { name: /Lock against automatic deletion/ });
        expect(lock).toHaveProperty('checked', false);
        fireEvent.click(lock);
        expect(lock).toHaveProperty('checked', true);

        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Start backup' }));
        });
        await waitFor(() =>
            expect(create).toHaveBeenCalledWith({
                name: 'Before the 1.21 upgrade',
                ignored: 'node_modules\ncache\nlogs/latest.log\nlogs/*\ncache/*',
                isLocked: true,
            })
        );
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('deleting asks for the exact backup name before calling remove', async () => {
        const remove = vi.fn(async () => true);
        rendered = renderView('server.backups', {
            themes,
            model: backupsModel({ actions: { ...backupsModel().actions, remove } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Delete Weekly world snapshot' }));
        const dialog = await screen.findByRole('dialog');
        const confirm = within(dialog).getByRole('button', { name: 'Delete backup' });

        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Weekly world' } });
        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Weekly world snapshot' } });
        expect(confirm).toHaveProperty('disabled', false);

        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Delete backup' }));
        });
        await waitFor(() => expect(remove).toHaveBeenCalledWith('b-ready'));
    });

    test('a locked backup cannot be deleted before it is unlocked', () => {
        rendered = renderView('server.backups', { themes, model: backupsModel() });

        const lockedDelete = screen.getByRole('button', { name: 'Delete Locked nightly' });
        expect(lockedDelete).toHaveProperty('disabled', true);
        expect(lockedDelete.getAttribute('title')).toBe('Unlock this backup before deleting it.');
    });

    test('restore passes the truncate choice and requires the exact name', async () => {
        const restore = vi.fn(async () => true);
        rendered = renderView('server.backups', {
            themes,
            model: backupsModel({ actions: { ...backupsModel().actions, restore } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Restore Weekly world snapshot' }));
        const dialog = await screen.findByRole('dialog');
        expect(restore).not.toHaveBeenCalled();

        fireEvent.click(within(dialog).getByRole('checkbox', { name: /Delete all files before restoring/ }));
        fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Weekly world snapshot' } });
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Restore backup' }));
        });
        await waitFor(() => expect(restore).toHaveBeenCalledWith('b-ready', true));
    });

    test('lock is immediate while unlocking asks for confirmation first', async () => {
        const toggleLock = vi.fn(async () => true);
        rendered = renderView('server.backups', {
            themes,
            model: backupsModel({ actions: { ...backupsModel().actions, toggleLock } }),
        });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Lock Weekly world snapshot' }));
        });
        await waitFor(() => expect(toggleLock).toHaveBeenCalledWith('b-ready'));

        toggleLock.mockClear();
        fireEvent.click(screen.getByRole('button', { name: 'Unlock Locked nightly' }));
        const dialog = await screen.findByRole('dialog');
        expect(toggleLock).not.toHaveBeenCalled();
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Unlock backup' }));
        });
        await waitFor(() => expect(toggleLock).toHaveBeenCalledWith('b-locked'));
    });

    test('download calls the model action and paging calls setPage', async () => {
        const download = vi.fn(async () => undefined);
        const setPage = vi.fn();
        rendered = renderView('server.backups', {
            themes,
            model: backupsModel({
                pagination: { page: 2, perPage: 4, total: 9, count: 4 },
                actions: { ...backupsModel().actions, download, setPage },
            }),
        });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Download Weekly world snapshot' }));
        });
        await waitFor(() => expect(download).toHaveBeenCalledWith('b-ready'));

        expect(screen.getByText('Showing 5–8 of 9 backups')).not.toBeNull();
        expect(screen.getByText('Page 2 of 3')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
        expect(setPage).toHaveBeenCalledWith(3);
        fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
        expect(setPage).toHaveBeenCalledWith(1);
    });

    test('hides actions the viewer may not use and explains a zero limit', () => {
        rendered = renderView('server.backups', {
            themes,
            model: backupsModel({
                backups: [],
                count: 0,
                limit: 0,
                pagination: { page: 1, perPage: 20, total: 0, count: 0 },
                permissions: { create: false, download: false, restore: false, delete: false },
            }),
        });

        expect(screen.getByText('No backups yet')).not.toBeNull();
        expect(screen.getAllByText(/backup limit is 0/).length).toBeGreaterThan(0);
        expect(screen.queryByRole('button', { name: 'Create backup' })).toBeNull();
    });

    test('hides every action in the read-only fixture', () => {
        rendered = renderView('server.backups', { themes, fixture: 'readOnly' });

        expect(screen.queryByRole('button', { name: 'Create backup' })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Download / })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Restore / })).toBeNull();
        // Only the bulk bar mentions "Delete selected" without the list exposing per-row actions.
        const list = screen.getByRole('region', { name: /backups/i });
        expect(within(list).queryByRole('button', { name: /^Delete / })).toBeNull();
        expect(within(list).queryByRole('button', { name: /^Lock / })).toBeNull();
        expect(
            within(list)
                .queryAllByRole('checkbox')
                .every((box) => (box as HTMLInputElement).disabled)
        ).toBe(true);
        expect((screen.getByRole('button', { name: 'Delete selected' }) as HTMLButtonElement).disabled).toBe(true);
    });
});

describe('page.server.backups', () => {
    test('shows the backup list once loaded', () => {
        rendered = renderView('page.server.backups', {
            themes,
            model: { loading: false, error: null, retry: vi.fn() },
        });

        expect(screen.getByRole('region', { name: 'Server backups' })).not.toBeNull();
        expect(screen.queryByRole('status', { name: 'Loading backups' })).toBeNull();
        expect(document.title).toBe('Backups');
    });

    test('shows the heading over a busy skeleton while loading', () => {
        rendered = renderView('page.server.backups', { themes, fixture: 'loading' });

        expect(screen.getByRole('heading', { level: 1, name: 'Backups' })).not.toBeNull();
        expect(screen.getByRole('status', { name: 'Loading backups' })).not.toBeNull();
    });

    test('shows the failure with a retry that calls the page model', () => {
        const retry = vi.fn();
        rendered = renderView('page.server.backups', {
            themes,
            model: { loading: false, error: 'Request failed with status code 500.', retry },
        });

        expect(screen.getByRole('alert')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledTimes(1);
    });
});

describe('backup selection and batch delete', () => {
    test('each card has a selection checkbox and locked backups cannot be selected', () => {
        rendered = renderView('server.backups', { themes, model: backupsModel() });

        expect(screen.getAllByRole('checkbox', { name: /^Select / })).toHaveLength(4);
        expect(screen.getByRole('checkbox', { name: 'Select Locked nightly' })).toHaveProperty('disabled', true);
        // The Stitch bulk bar is always visible on the list; nothing is selected yet.
        const bar = screen.getByRole('region', { name: 'Backup selection' });
        expect(within(bar).getByText('0 selected')).not.toBeNull();
        expect(within(bar).getByRole('button', { name: 'Delete selected' })).toHaveProperty('disabled', true);
        expect(within(bar).getByRole('button', { name: 'Clear selection' })).toHaveProperty('disabled', true);
    });

    test('selecting one shows the selection bar with Select all and Delete selected', () => {
        rendered = renderView('server.backups', { themes, model: backupsModel() });

        fireEvent.click(screen.getByRole('checkbox', { name: 'Select Weekly world snapshot' }));
        const bar = screen.getByRole('region', { name: 'Backup selection' });
        expect(within(bar).getByText('1 selected')).not.toBeNull();
        expect(within(bar).getByRole('button', { name: 'Select all' })).not.toBeNull();
        expect(within(bar).getByRole('button', { name: 'Delete selected' })).not.toBeNull();
        expect(within(bar).getByRole('button', { name: 'Clear selection' })).not.toBeNull();
    });

    test('Select all selects every deletable backup and skips the locked one', () => {
        rendered = renderView('server.backups', { themes, model: backupsModel() });

        fireEvent.click(screen.getByRole('checkbox', { name: 'Select Weekly world snapshot' }));
        fireEvent.click(screen.getByRole('button', { name: 'Select all' }));

        expect(within(screen.getByRole('region', { name: 'Backup selection' })).getByText('3 selected')).not.toBeNull();
        expect(screen.getByRole('checkbox', { name: 'Select Locked nightly' })).toHaveProperty('checked', false);
        expect(screen.getByRole('checkbox', { name: 'Select Weekly world snapshot' })).toHaveProperty('checked', true);
        expect(screen.getByRole('checkbox', { name: 'Select Nightly backup' })).toHaveProperty('checked', true);
        expect(screen.getByRole('checkbox', { name: 'Select Plugin test' })).toHaveProperty('checked', true);
    });

    test('batch delete asks for confirmation and removes each selected backup', async () => {
        const remove = vi.fn(async () => true);
        rendered = renderView('server.backups', {
            themes,
            model: backupsModel({ actions: { ...backupsModel().actions, remove } }),
        });

        fireEvent.click(screen.getByRole('checkbox', { name: 'Select Weekly world snapshot' }));
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select Nightly backup' }));
        fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }));

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Delete 2 selected backups?')).not.toBeNull();
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Delete 2 backups' }));
        });

        await waitFor(() => expect(remove).toHaveBeenCalledTimes(2));
        expect(remove).toHaveBeenCalledWith('b-ready');
        expect(remove).toHaveBeenCalledWith('b-progress');
        // Selection is cleared once the batch completes: the bar is back to "0 selected".
        await waitFor(() =>
            expect(
                within(screen.getByRole('region', { name: 'Backup selection' })).getByText('0 selected')
            ).not.toBeNull()
        );
        expect(screen.getByRole('checkbox', { name: 'Select Weekly world snapshot' })).toHaveProperty('checked', false);
    });
});

/** Renders the list with some of its actions replaced. */
function renderBackups(
    actions: Partial<BackupListModel['actions']> = {},
    overrides: Partial<BackupListModel> = {}
): void {
    const model = backupsModel(overrides);
    rendered = renderView('server.backups', {
        themes,
        model: { ...model, actions: { ...model.actions, ...actions } },
    });
}

async function openDialog(trigger: string): Promise<HTMLElement> {
    fireEvent.click(screen.getByRole('button', { name: trigger }));

    return screen.findByRole('dialog');
}

async function press(scope: HTMLElement, name: string): Promise<void> {
    await act(async () => {
        fireEvent.click(within(scope).getByRole('button', { name }));
    });
}

const escape = (dialog: HTMLElement) => fireEvent.keyDown(dialog, { key: 'Escape' });

const NAME = 'Weekly world snapshot';

describe('restore, delete and unlock confirmations', () => {
    const confirmations = [
        {
            action: 'restore',
            trigger: `Restore ${NAME}`,
            confirm: 'Restore backup',
            busy: 'Restoring',
            typed: true,
        },
        { action: 'remove', trigger: `Delete ${NAME}`, confirm: 'Delete backup', busy: 'Deleting', typed: true },
        {
            action: 'toggleLock',
            trigger: 'Unlock Locked nightly',
            confirm: 'Unlock backup',
            busy: 'Unlocking',
            typed: false,
        },
    ] as const;

    async function confirm({ trigger, confirm: label, typed }: (typeof confirmations)[number]): Promise<HTMLElement> {
        const dialog = await openDialog(trigger);
        if (typed) fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: NAME } });
        await press(dialog, label);

        return dialog;
    }

    test.each(confirmations)('$action closes the dialog once the panel accepts it', async (confirmation) => {
        const run = vi.fn(async () => true);
        renderBackups({ [confirmation.action]: run });

        await confirm(confirmation);

        expect(run).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test.each(confirmations)('$action keeps the dialog for another try when it is refused', async (confirmation) => {
        const run = vi.fn(async () => false);
        renderBackups({ [confirmation.action]: run });

        const dialog = await confirm(confirmation);
        await press(dialog, confirmation.confirm);

        expect(run).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('dialog')).not.toBeNull();
    });

    test.each(confirmations)('$action keeps the dialog for another try when it fails', async (confirmation) => {
        const run = vi.fn(async () => Promise.reject(new Error('500')));
        renderBackups({ [confirmation.action]: run });

        const dialog = await confirm(confirmation);
        await press(dialog, confirmation.confirm);

        expect(run).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('dialog')).not.toBeNull();
    });

    test.each(confirmations)('$action cannot be cancelled or repeated while it runs', async (confirmation) => {
        const request = deferred<boolean>();
        const run = vi.fn(() => request.promise);
        renderBackups({ [confirmation.action]: run });

        const dialog = await confirm(confirmation);
        expect(within(dialog).getByRole('button', { name: confirmation.busy })).toHaveProperty('disabled', true);
        expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveProperty('disabled', true);
        escape(dialog);
        expect(screen.queryByRole('dialog')).not.toBeNull();
        expect(run).toHaveBeenCalledTimes(1);

        await act(async () => request.resolve(true));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test.each(confirmations)('cancelling $action changes nothing', async ({ action, trigger }) => {
        const run = vi.fn(async () => true);
        renderBackups({ [action]: run });

        const dialog = await openDialog(trigger);
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(run).not.toHaveBeenCalled();
    });

    test('the choice to delete the files is not carried over to the next restore', async () => {
        const restore = vi.fn(async () => true);
        renderBackups({ restore });

        const first = await openDialog(`Restore ${NAME}`);
        fireEvent.click(within(first).getByRole('checkbox', { name: 'Delete all files before restoring' }));
        fireEvent.click(within(first).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        await confirm(confirmations[0]);
        expect(restore).toHaveBeenCalledWith('b-ready', false);
    });
});

describe('creating a backup', () => {
    async function openCreate(): Promise<HTMLElement> {
        return openDialog('Create backup');
    }

    const nameField = (dialog: HTMLElement) => within(dialog).getByLabelText('Backup name');

    test('refuses a name that is too long and lets the user correct it', async () => {
        const create = vi.fn(async () => true);
        renderBackups({ create }, { validateName: (name) => (name === 'too long' ? 'invalid' : undefined) });

        const dialog = await openCreate();
        fireEvent.change(nameField(dialog), { target: { value: '  too long  ' } });
        await press(dialog, 'Start backup');

        const message = within(dialog).getByText('The backup name must not exceed 191 characters.');
        expect(create).not.toHaveBeenCalled();
        expect(nameField(dialog).getAttribute('aria-invalid')).toBe('true');
        expect(nameField(dialog).getAttribute('aria-describedby')).toBe(message.id);

        fireEvent.change(nameField(dialog), { target: { value: 'short' } });
        expect(within(dialog).queryByText('The backup name must not exceed 191 characters.')).toBeNull();
        expect(nameField(dialog).getAttribute('aria-invalid')).toBeNull();
        await press(dialog, 'Start backup');
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ name: 'short' }));
    });

    test('a path the theme always ignores is not sent twice', async () => {
        const create = vi.fn(async () => true);
        renderBackups({ create });

        const dialog = await openCreate();
        fireEvent.change(within(dialog).getByLabelText('Ignored files (optional)'), {
            target: { value: ' cache \n\nworld_old\n' },
        });
        await press(dialog, 'Start backup');

        expect(create).toHaveBeenCalledWith({
            name: '',
            ignored: 'node_modules\ncache\nlogs/latest.log\nworld_old',
            isLocked: false,
        });
    });

    test('locking is not offered without the delete permission', async () => {
        const create = vi.fn(async () => true);
        renderBackups({ create }, { permissions: { create: true, download: true, restore: true, delete: false } });

        const dialog = await openCreate();
        expect(within(dialog).queryByRole('checkbox')).toBeNull();
        await press(dialog, 'Start backup');
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ isLocked: false }));
    });

    test.each([
        ['refused', async () => false],
        ['failed', async () => Promise.reject(new Error('500'))],
    ])('keeps what was typed when the request is %s', async (_case, create) => {
        renderBackups({ create });

        const dialog = await openCreate();
        fireEvent.change(nameField(dialog), { target: { value: 'Before the update' } });
        await press(dialog, 'Start backup');

        expect(expectBackup).not.toHaveBeenCalled();
        expect(screen.queryByRole('dialog')).not.toBeNull();
        expect(nameField(dialog)).toHaveProperty('value', 'Before the update');
        expect(within(dialog).getByRole('button', { name: 'Start backup' })).toHaveProperty('disabled', false);
    });

    test('blocks the form while the request runs and sends it once', async () => {
        const request = deferred<boolean>();
        const create = vi.fn(() => request.promise);
        renderBackups({ create });

        const dialog = await openCreate();
        await press(dialog, 'Start backup');

        expect(within(dialog).getByRole('button', { name: 'Starting' })).toHaveProperty('disabled', true);
        expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveProperty('disabled', true);
        expect(nameField(dialog)).toHaveProperty('disabled', true);
        fireEvent.submit(dialog.querySelector('form')!);
        escape(dialog);
        expect(create).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('dialog')).not.toBeNull();
        expect(expectBackup).not.toHaveBeenCalled();

        await act(async () => request.resolve(true));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(expectBackup).toHaveBeenCalledTimes(1);
    });

    test('Cancel closes the form without a request', async () => {
        const create = vi.fn(async () => true);
        renderBackups({ create });

        const dialog = await openCreate();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(create).not.toHaveBeenCalled();
    });

    test('is not offered once the server has used its limit', () => {
        renderBackups({}, { limit: 3, count: 3 });
        expect(screen.queryByRole('button', { name: 'Create backup' })).toBeNull();
    });
});

describe('an empty list', () => {
    const NOTHING = { page: 1, perPage: 20, total: 0, count: 0 };

    test('invites to create the first backup', async () => {
        renderBackups({}, { backups: [], count: 0, pagination: NOTHING });

        expect(screen.getByText('This server does not have any backups yet.')).not.toBeNull();
        expect(screen.queryByRole('navigation', { name: 'Backup pages' })).toBeNull();
        const buttons = screen.getAllByRole('button', { name: 'Create backup' });
        expect(buttons).toHaveLength(2);
        fireEvent.click(buttons[1]!);
        expect(within(await screen.findByRole('dialog')).getByLabelText('Backup name')).not.toBeNull();
    });

    test('a page past the end leads back to the first one', () => {
        const setPage = vi.fn();
        renderBackups({ setPage }, { backups: [], pagination: { page: 4, perPage: 20, total: 41, count: 0 } });

        expect(screen.getByRole('heading', { name: 'No backups on this page' })).not.toBeNull();
        expect(screen.getByText('This page is past the end of the backup list.')).not.toBeNull();
        expect(screen.queryByText(/^Showing/)).toBeNull();
        expect(screen.getByText('Page 4 of 4')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Next page' })).toHaveProperty('disabled', true);

        fireEvent.click(screen.getByRole('button', { name: 'First page' }));
        expect(setPage).toHaveBeenCalledWith(1);
    });
});

describe('row actions', () => {
    test('an unfinished or failed backup can only be deleted', () => {
        renderBackups();

        for (const name of ['Nightly backup', 'Plugin test']) {
            expect(screen.queryByRole('button', { name: `Download ${name}` })).toBeNull();
            expect(screen.queryByRole('button', { name: `Restore ${name}` })).toBeNull();
            expect(screen.queryByRole('button', { name: `Lock ${name}` })).toBeNull();
            expect(screen.getByRole('button', { name: `Delete ${name}` })).toHaveProperty('disabled', false);
        }
    });

    test.each(['download', 'remove', 'restore', 'lock'] as const)(
        'every row action waits while a %s is running',
        (running) => {
            const idle = { download: false, remove: false, restore: false, lock: false };
            renderBackups({}, { pending: { ...idle, [running]: true } });

            for (const action of ['Download', 'Restore', 'Lock', 'Delete']) {
                expect(screen.getByRole('button', { name: `${action} ${NAME}` })).toHaveProperty('disabled', true);
            }
        }
    );

    test('a failed download or lock leaves the row usable', async () => {
        const download = vi.fn(async () => Promise.reject(new Error('500')));
        const toggleLock = vi.fn(async () => Promise.reject(new Error('500')));
        renderBackups({ download, toggleLock });

        await press(document.body, `Download ${NAME}`);
        await press(document.body, `Lock ${NAME}`);

        expect(download).toHaveBeenCalledWith('b-ready');
        expect(toggleLock).toHaveBeenCalledWith('b-ready');
        expect(screen.getByRole('button', { name: `Download ${NAME}` })).toHaveProperty('disabled', false);
    });

    test('an unreadable creation date is shown as it came', () => {
        renderBackups({}, { backups: [backup({ createdAt: 'unknown date' })] });
        expect(screen.getByText('unknown date').tagName).toBe('TIME');
    });
});

describe('changing the selection', () => {
    const selection = () => screen.getByRole('region', { name: 'Backup selection' });
    const select = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name: `Select ${name}` }));

    test('a second click takes a backup out and Clear selection empties it', () => {
        renderBackups();

        select(NAME);
        select('Plugin test');
        select(NAME);
        expect(within(selection()).getByText('1 selected')).not.toBeNull();
        expect(screen.getByRole('checkbox', { name: `Select ${NAME}` })).toHaveProperty('checked', false);

        fireEvent.click(within(selection()).getByRole('button', { name: 'Clear selection' }));
        expect(within(selection()).getByText('0 selected')).not.toBeNull();
    });

    test('backups that could not be deleted stay selected', async () => {
        const remove = vi.fn(async (uuid: string) => {
            if (uuid === 'b-progress') throw new Error('409');

            return uuid !== 'b-failed';
        });
        renderBackups({ remove });

        fireEvent.click(within(selection()).getByRole('button', { name: 'Select all' }));
        const dialog = await openDialog('Delete selected');
        await press(dialog, 'Delete 3 backups');

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(remove.mock.calls.map(([uuid]) => uuid)).toEqual(['b-ready', 'b-progress', 'b-failed']);
        expect(within(selection()).getByText('2 selected')).not.toBeNull();
        expect(screen.getByRole('checkbox', { name: `Select ${NAME}` })).toHaveProperty('checked', false);
        expect(screen.getByRole('checkbox', { name: 'Select Nightly backup' })).toHaveProperty('checked', true);
        expect(screen.getByRole('checkbox', { name: 'Select Plugin test' })).toHaveProperty('checked', true);
    });

    test('the batch cannot be cancelled while it runs', async () => {
        const request = deferred<boolean>();
        renderBackups({ remove: () => request.promise });

        select(NAME);
        const dialog = await openDialog('Delete selected');
        expect(within(dialog).getByText('Delete 1 selected backup?')).not.toBeNull();
        await press(dialog, 'Delete 1 backup');

        expect(within(dialog).getByRole('button', { name: 'Deleting...' })).toHaveProperty('disabled', true);
        escape(dialog);
        expect(screen.queryByRole('dialog')).not.toBeNull();

        await act(async () => request.resolve(true));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('cancelling the batch keeps the selection', async () => {
        const remove = vi.fn(async () => true);
        renderBackups({ remove });

        select(NAME);
        const dialog = await openDialog('Delete selected');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(remove).not.toHaveBeenCalled();
        expect(within(selection()).getByText('1 selected')).not.toBeNull();
    });
});
