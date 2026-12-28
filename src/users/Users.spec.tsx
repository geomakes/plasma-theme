import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { SubuserPermissionsSlotData } from '@pterodactyl/sdk';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import {
    defineTheme,
    type SubuserFormModel,
    type SubuserListModel,
    type SubuserPermissionGroup,
    type SubuserSummary,
} from '@pterodactyl/sdk/theme';
import { usersViews } from './index';
import { resetTestLocale, translate } from '../activity/testI18n';
import { deferred } from '../activity/testSupport';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('../activity/testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const themes = [defineTheme({ views: usersViews })];
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
});

const viewer: SubuserSummary = {
    uuid: 'u-alex',
    email: 'alex@example.test',
    image: '',
    twoFactor: true,
    permissions: ['websocket.connect', 'control.console', 'control.start', 'control.stop'],
    permissionCount: 3,
    self: true,
};

const sam: SubuserSummary = {
    uuid: 'u-sam',
    email: 'sam@example.test',
    image: '',
    twoFactor: false,
    permissions: ['websocket.connect', 'backup.read', 'backup.create'],
    permissionCount: 2,
    self: false,
};

function listModel(overrides: Partial<SubuserListModel> = {}): SubuserListModel {
    return {
        serverId: 'a1b2c3d4',
        subusers: [viewer, sam],
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        deleting: false,
        remove: vi.fn(async () => true),
        ...overrides,
    };
}

const groups: readonly SubuserPermissionGroup[] = [
    {
        name: 'control',
        description: 'Control the server.',
        permissions: [
            {
                key: 'control.console',
                label: 'console',
                description: 'Send commands to the server console.',
                editable: true,
            },
            { key: 'control.start', label: 'start', description: 'Start the server.', editable: true },
        ],
    },
    {
        name: 'backup',
        description: 'Manage backups.',
        permissions: [
            { key: 'backup.read', label: 'read', description: 'View backups.', editable: true },
            { key: 'backup.create', label: 'create', description: 'Create backups.', editable: true },
        ],
    },
];

const EDITABLE = ['control.console', 'control.start', 'backup.read', 'backup.create'];

function formModel(overrides: Partial<SubuserFormModel> = {}): SubuserFormModel {
    const mode = overrides.mode ?? 'create';
    const base: SubuserFormModel = {
        mode,
        subuser: null,
        loading: false,
        failed: false,
        canEdit: true,
        restricted: false,
        groups,
        editable: EDITABLE,
        values: { email: '', permissions: [] },
        saving: false,
        validateEmail: (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? undefined : 'invalid'),
        save: vi.fn(async () => true),
        permissionSlot: (selected, submitting, update) => ({
            mode,
            selectedPermissions: selected,
            editablePermissions: EDITABLE,
            disabled: submitting,
            setPermissions: (requested) => update([...requested]),
        }),
    };

    return { ...base, ...overrides };
}

function PermissionsProbe({ data }: { readonly data: SubuserPermissionsSlotData }) {
    return (
        <div data-testid='permissions-slot'>
            <span data-testid='slot-selected'>{data.selectedPermissions.join(',')}</span>
            <button type='button' onClick={() => data.setPermissions([...data.selectedPermissions, 'backup.read'])}>
                Grant backup
            </button>
        </div>
    );
}

describe('server.subusers', () => {
    test('renders the real emails, 2FA state, permission count and group chips', () => {
        rendered = renderView('server.subusers', { themes, model: listModel() });

        expect(screen.getByRole('heading', { level: 1, name: 'Server subusers' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'alex@example.test' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'sam@example.test' })).not.toBeNull();
        expect(screen.getByText('2FA enabled')).not.toBeNull();
        expect(screen.getByText('2FA disabled')).not.toBeNull();
        expect(screen.getByText('3 permissions assigned')).not.toBeNull();
        expect(screen.getByText('2 permissions assigned')).not.toBeNull();
        expect(screen.getAllByText('Control').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Backups').length).toBeGreaterThan(0);
        expect(screen.getByText('You')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Edit permissions for sam@example.test' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Revoke access for sam@example.test' })).not.toBeNull();
    });

    test('offers no actions on the viewer’s own row', () => {
        rendered = renderView('server.subusers', { themes, model: listModel() });

        expect(screen.queryByRole('button', { name: 'Edit permissions for alex@example.test' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Revoke access for alex@example.test' })).toBeNull();
    });

    test('revokes access only after the confirmation and passes the uuid', async () => {
        const remove = vi.fn(async () => true);
        rendered = renderView('server.subusers', { themes, model: listModel({ remove }) });

        fireEvent.click(screen.getByRole('button', { name: 'Revoke access for sam@example.test' }));
        const dialog = await screen.findByRole('dialog');
        expect(remove).not.toHaveBeenCalled();

        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke access' }));
        });
        await waitFor(() => expect(remove).toHaveBeenCalledWith('u-sam'));
    });

    test('hides every action when the viewer has no user permissions', () => {
        rendered = renderView('server.subusers', {
            themes,
            model: listModel({ canCreate: false, canUpdate: false, canDelete: false }),
        });

        expect(screen.queryByRole('button', { name: 'Add user' })).toBeNull();
        expect(screen.queryByRole('button', { name: /Edit permissions/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /Revoke access/ })).toBeNull();
    });

    test('opens the engine subuser form from Add user, validates the email and closes on save', async () => {
        rendered = renderView('server.subusers', { themes, model: listModel() });

        fireEvent.click(screen.getByRole('button', { name: 'Add user' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Add subuser to server')).not.toBeNull();

        const email = within(dialog).getByLabelText('User email');
        fireEvent.change(email, { target: { value: 'not-an-email' } });
        fireEvent.blur(email);
        expect(within(dialog).getByText('Enter a valid email address.')).not.toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Invite user' }));
        expect(screen.getByRole('dialog')).not.toBeNull();

        fireEvent.change(email, { target: { value: 'new@example.test' } });
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Invite user' }));
        });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
});

describe('server.subuserForm', () => {
    test('renders the permissions slot with the selected set and applies its setter', () => {
        rendered = renderView('server.subuserForm', {
            themes,
            model: formModel(),
            slots: { 'server.users.permissions.before': PermissionsProbe },
        });

        expect(screen.getByTestId('permissions-slot')).not.toBeNull();
        expect(screen.getByTestId('slot-selected').textContent).toBe('');
        expect(screen.getByRole('checkbox', { name: /^read / })).toHaveProperty('checked', false);

        fireEvent.click(screen.getByRole('button', { name: 'Grant backup' }));
        expect(screen.getByTestId('slot-selected').textContent).toBe('backup.read');
        expect(screen.getByRole('checkbox', { name: /^read / })).toHaveProperty('checked', true);
    });

    test('invites with the typed email and the selected permissions', async () => {
        const save = vi.fn(async () => true);
        const onClose = vi.fn();
        rendered = renderView('server.subuserForm', {
            themes,
            model: formModel({ save }),
            input: { onClose },
        });

        fireEvent.change(screen.getByLabelText('User email'), { target: { value: 'new@example.test' } });
        fireEvent.click(screen.getByRole('checkbox', { name: /^start / }));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Invite user' }));
        });

        await waitFor(() =>
            expect(save).toHaveBeenCalledWith({
                email: 'new@example.test',
                permissions: ['control.start'],
            })
        );
        expect(onClose).toHaveBeenCalled();
    });

    test('edits an existing subuser without showing the email field', async () => {
        const save = vi.fn(async () => true);
        const onClose = vi.fn();
        rendered = renderView('server.subuserForm', {
            themes,
            model: formModel({
                mode: 'edit',
                subuser: sam,
                values: { email: sam.email, permissions: sam.permissions },
                save,
            }),
            input: { onClose },
        });

        expect(screen.queryByLabelText('User email')).toBeNull();
        expect(screen.getByText('Permissions for sam@example.test')).not.toBeNull();
        expect(screen.getByRole('checkbox', { name: /^read / })).toHaveProperty('checked', true);

        fireEvent.click(screen.getByRole('checkbox', { name: /^start / }));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Save permissions' }));
        });

        await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
        expect(save).toHaveBeenCalledWith({
            email: 'sam@example.test',
            permissions: expect.arrayContaining(['backup.read', 'control.start']),
        });
    });

    test('view-only renders disabled checks, no save and a Close action', () => {
        rendered = renderView('server.subuserForm', {
            themes,
            fixture: 'viewOnly',
            input: { onClose: vi.fn() },
        });

        expect(screen.getByText(/cannot change them/)).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Save permissions' })).toBeNull();
        expect(screen.getByRole('checkbox', { name: /^start / })).toHaveProperty('disabled', true);
        expect(screen.getByRole('button', { name: 'Close' })).not.toBeNull();
    });
});

describe('page.server.users and page.server.users.create', () => {
    test('the users page shows the heading over a busy skeleton while loading', () => {
        rendered = renderView('page.server.users', { themes, fixture: 'loading' });

        expect(screen.getByRole('heading', { level: 1, name: 'Server subusers' })).not.toBeNull();
        expect(screen.getByRole('status', { name: 'Loading subusers' })).not.toBeNull();
    });

    test('the users page shows the subusers once loaded', () => {
        rendered = renderView('page.server.users', {
            themes,
            model: { loading: false, error: null, retry: vi.fn() },
        });

        expect(screen.getByRole('region', { name: 'Users with access' })).not.toBeNull();
        expect(screen.queryByRole('status', { name: 'Loading subusers' })).toBeNull();
        expect(document.title).toBe('Server subusers');
    });

    test('the users page shows the failure with a retry', () => {
        const retry = vi.fn();
        rendered = renderView('page.server.users', {
            themes,
            model: { loading: false, error: 'Request failed with status code 500.', retry },
        });

        expect(screen.getByRole('alert').textContent).toContain('Request failed with status code 500.');
        expect(screen.queryByRole('region', { name: 'Users with access' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledTimes(1);
    });

    test('the invite page keeps its heading over a busy skeleton while loading', () => {
        rendered = renderView('page.server.users.create', { themes, model: { serverId: 'a1b2c3d4', loading: true } });

        expect(screen.getByRole('heading', { level: 1, name: 'Add subuser' })).not.toBeNull();
        expect(screen.getByRole('status', { name: 'Loading the permission form' })).not.toBeNull();
        expect(screen.queryByLabelText('User email')).toBeNull();
    });

    test('the standalone invite page frames the inline form with a back link', () => {
        rendered = renderView('page.server.users.create', { themes, fixture: 'default' });

        expect(screen.getByRole('heading', { level: 1, name: 'Add subuser' })).not.toBeNull();
        const back = screen.getByRole('link', { name: 'Back to users' });
        expect(back.getAttribute('href')).toBe('/server/a1b2c3d4/users');
        expect(screen.getByLabelText('User email')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Invite user' })).not.toBeNull();
    });
});

const failing = () => vi.fn(async () => Promise.reject(new Error('500')));

async function click(element: HTMLElement): Promise<void> {
    await act(async () => {
        fireEvent.click(element);
    });
}

const button = (name: string, scope: HTMLElement = document.body) => within(scope).getByRole('button', { name });
const checkbox = (name: string | RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

describe('a subuser card', () => {
    const show = (overrides: Partial<SubuserSummary>) => {
        rendered = renderView('server.subusers', {
            themes,
            model: listModel({ subusers: [{ ...sam, ...overrides }] }),
        });
    };

    test('counts a single permission in the singular', () => {
        show({ permissionCount: 1 });
        expect(screen.getByText('1 permission assigned')).not.toBeNull();
    });

    test('shows three groups and names the rest on the last chip', () => {
        show({
            permissions: [
                'websocket.connect',
                'control.start',
                'control.stop',
                'user.read',
                'file.read',
                'allocation.read',
                'billing.pay',
            ],
        });

        expect(screen.getByText('Control')).not.toBeNull();
        expect(screen.getByText('Users')).not.toBeNull();
        expect(screen.getByText('Files')).not.toBeNull();
        expect(screen.queryByText('Network')).toBeNull();
        expect(screen.queryByText('Console')).toBeNull();
        const rest = screen.getByText('+2 more');
        // A group the theme does not know (an extension's) is named after its key.
        expect(rest.getAttribute('title')).toBe('Network, Billing');
        expect(rest.getAttribute('aria-label')).toBe('Also: Network, Billing');
    });

    test('falls back to the initials when the picture does not load', () => {
        show({ email: 'sam.rivera@example.test', image: 'https://cdn.example.test/sam.png' });

        const image = document.querySelector('article img')!;
        expect(image.getAttribute('src')).toBe('https://cdn.example.test/sam.png');
        expect(screen.queryByText('SR')).toBeNull();
        fireEvent.error(image);
        expect(document.querySelector('article img')).toBeNull();
        expect(screen.getByText('SR')).not.toBeNull();
    });
});

describe('the subuser list', () => {
    test('an empty list invites through the form', async () => {
        rendered = renderView('server.subusers', { themes, model: listModel({ subusers: [] }) });

        expect(screen.getByRole('heading', { name: 'No subusers yet' })).not.toBeNull();
        const add = screen.getAllByRole('button', { name: 'Add user' });
        expect(add).toHaveLength(2);
        fireEvent.click(add[1]!);
        expect(within(await screen.findByRole('dialog')).getByText('Add subuser to server')).not.toBeNull();
    });

    test('an empty list without the invite permission offers no button', () => {
        rendered = renderView('server.subusers', { themes, model: listModel({ subusers: [], canCreate: false }) });
        expect(screen.getByRole('heading', { name: 'No subusers yet' })).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Add user' })).toBeNull();
    });

    test('Permissions opens the form and Cancel closes it', async () => {
        rendered = renderView('server.subusers', { themes, model: listModel() });

        fireEvent.click(button('Edit permissions for sam@example.test'));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(button('Cancel', dialog));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
});

describe('revoking access', () => {
    async function openRevocation(remove: SubuserListModel['remove']): Promise<HTMLElement> {
        rendered = renderView('server.subusers', { themes, model: listModel({ remove }) });
        fireEvent.click(button('Revoke access for sam@example.test'));

        return screen.findByRole('dialog');
    }

    test('Cancel keeps the subuser', async () => {
        const remove = vi.fn(async () => true);
        const dialog = await openRevocation(remove);

        fireEvent.click(button('Cancel', dialog));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(remove).not.toHaveBeenCalled();
    });

    test.each([
        ['refused', () => vi.fn(async () => false)],
        ['failed', failing],
    ])('a %s request keeps the dialog for another try', async (_case, createRemove) => {
        const remove = createRemove();
        const dialog = await openRevocation(remove);

        await click(button('Revoke access', dialog));
        await click(button('Revoke access', dialog));
        expect(remove).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('dialog')).not.toBeNull();
    });

    test('cannot be cancelled while it runs', async () => {
        const request = deferred<boolean>();
        const dialog = await openRevocation(() => request.promise);

        await click(button('Revoke access', dialog));
        expect(button('Revoking', dialog)).toHaveProperty('disabled', true);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeNull();

        await act(async () => request.resolve(true));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
});

describe('choosing permissions', () => {
    function showForm(overrides: Partial<SubuserFormModel> = {}): void {
        rendered = renderView('server.subuserForm', { themes, model: formModel(overrides) });
    }

    const isMixed = (name: string) => checkbox(name).indeterminate;

    test('a group checkbox grants and revokes its whole group', () => {
        showForm();

        fireEvent.click(checkbox('Select all Control permissions'));
        expect(checkbox(/^console /).checked).toBe(true);
        expect(checkbox(/^start /).checked).toBe(true);
        expect(checkbox(/^read /).checked).toBe(false);
        expect(isMixed('Select all permissions')).toBe(true);

        fireEvent.click(checkbox('Select all Control permissions'));
        expect(checkbox(/^console /).checked).toBe(false);
        expect(isMixed('Select all permissions')).toBe(false);
    });

    test('a partly granted group is mixed until its last permission is granted', () => {
        showForm();

        fireEvent.click(checkbox(/^console /));
        expect(isMixed('Select all Control permissions')).toBe(true);
        expect(checkbox('Select all Control permissions').checked).toBe(false);

        fireEvent.click(checkbox(/^start /));
        expect(isMixed('Select all Control permissions')).toBe(false);
        expect(checkbox('Select all Control permissions').checked).toBe(true);
    });

    test('all permissions are sent when everything is selected', async () => {
        const save = vi.fn(async () => true);
        showForm({ save });

        fireEvent.click(checkbox('Select all permissions'));
        fireEvent.change(screen.getByLabelText('User email'), { target: { value: ' new@example.test ' } });
        await click(button('Invite user'));
        expect(save).toHaveBeenCalledWith({ email: 'new@example.test', permissions: EDITABLE });
    });

    test('permissions the viewer does not hold cannot be granted, not even with the group', () => {
        const [control] = groups;
        showForm({
            restricted: true,
            groups: [
                {
                    ...control!,
                    permissions: control!.permissions.map((permission) => ({
                        ...permission,
                        editable: permission.key === 'control.start',
                    })),
                },
                {
                    name: 'billing',
                    description: '',
                    permissions: [{ key: 'billing.pay', label: 'pay', description: '', editable: false }],
                },
            ],
            editable: ['control.start'],
        });

        expect(screen.getByText('Only permissions your account already holds can be granted.')).not.toBeNull();
        expect(checkbox(/^console /).disabled).toBe(true);
        fireEvent.click(checkbox('Select all Control permissions'));
        expect(checkbox(/^start /).checked).toBe(true);
        expect(checkbox(/^console /).checked).toBe(false);

        // A group with nothing to grant has no group checkbox; an unknown group is named after its key.
        expect(screen.getByRole('heading', { name: 'Billing' })).not.toBeNull();
        expect(screen.queryByRole('checkbox', { name: 'Select all Billing permissions' })).toBeNull();
        expect(checkbox('pay').disabled).toBe(true);
    });

    test('nothing can be selected when the viewer may grant nothing', () => {
        showForm({ editable: [] });
        expect(checkbox('Select all permissions').disabled).toBe(true);
    });
});

describe('sending the subuser form', () => {
    const email = () => screen.getByLabelText('User email');

    function showForm(overrides: Partial<SubuserFormModel>, onClose?: () => void): void {
        rendered = renderView('server.subuserForm', {
            themes,
            model: formModel(overrides),
            ...(onClose === undefined ? {} : { input: { onClose } }),
        });
    }

    test('an invalid email is explained, not sent, and cleared on edit', async () => {
        const save = vi.fn(async () => true);
        showForm({ save });

        fireEvent.change(email(), { target: { value: 'nobody' } });
        await click(button('Invite user'));
        expect(save).not.toHaveBeenCalled();
        const message = screen.getByText('Enter a valid email address.');
        expect(email().getAttribute('aria-describedby')).toBe(message.id);
        expect(email().getAttribute('aria-invalid')).toBe('true');

        fireEvent.change(email(), { target: { value: 'nobody@' } });
        expect(screen.queryByText('Enter a valid email address.')).toBeNull();
    });

    test('leaving the field with a valid email shows no error', () => {
        showForm({});
        fireEvent.change(email(), { target: { value: ' new@example.test ' } });
        fireEvent.blur(email());
        expect(screen.queryByText('Enter a valid email address.')).toBeNull();
    });

    test.each([
        ['refused', () => vi.fn(async () => false)],
        ['failed', failing],
    ])('a %s invitation keeps the form open with what was typed', async (_case, createSave) => {
        const save = createSave();
        const onClose = vi.fn();
        showForm({ save }, onClose);

        fireEvent.change(email(), { target: { value: 'new@example.test' } });
        await click(button('Invite user'));

        expect(save).toHaveBeenCalledTimes(1);
        expect(onClose).not.toHaveBeenCalled();
        expect(email()).toHaveProperty('value', 'new@example.test');
        expect(button('Invite user')).toHaveProperty('disabled', false);
    });

    test('is locked while it saves and sent once', async () => {
        const request = deferred<boolean>();
        const save = vi.fn(() => request.promise);
        const onClose = vi.fn();
        showForm({ save }, onClose);

        fireEvent.change(email(), { target: { value: 'new@example.test' } });
        await click(button('Invite user'));
        expect(button('Saving')).toHaveProperty('disabled', true);
        expect(button('Cancel')).toHaveProperty('disabled', true);
        expect(email()).toHaveProperty('disabled', true);
        expect(checkbox(/^start /).disabled).toBe(true);
        fireEvent.submit(document.querySelector('form')!);
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        expect(save).toHaveBeenCalledTimes(1);
        expect(onClose).not.toHaveBeenCalled();

        await act(async () => request.resolve(true));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    test('a viewer who may not edit cannot send it with the keyboard either', async () => {
        const save = vi.fn(async () => true);
        showForm({ save, canEdit: false });

        fireEvent.blur(email());
        expect(screen.queryByText('Enter a valid email address.')).toBeNull();
        fireEvent.submit(document.querySelector('form')!);
        await act(async () => undefined);
        expect(save).not.toHaveBeenCalled();
    });
});

describe('the subuser form without its catalogue', () => {
    const failure = translate('en', 'users', 'catalogue_failed');

    test('shows a skeleton while it loads, on the page and in the dialog', () => {
        rendered = renderView('server.subuserForm', { themes, model: formModel({ loading: true }) });
        expect(screen.getByRole('status', { name: 'Loading permissions' })).not.toBeNull();
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Invite user' })).toBeNull();
        rendered.unmount();

        rendered = renderView('server.subuserForm', {
            themes,
            model: formModel({ loading: true }),
            input: { onClose: vi.fn() },
        });
        const dialog = screen.getByRole('dialog', { name: 'Add subuser to server' });
        expect(within(dialog).getByRole('status', { name: 'Loading permissions' })).not.toBeNull();
    });

    test('says that it could not be loaded, on the page and in a dialog that closes', () => {
        rendered = renderView('server.subuserForm', { themes, model: formModel({ failed: true }) });
        expect(screen.getByRole('alert').textContent).toBe(failure);
        expect(screen.queryByRole('dialog')).toBeNull();
        rendered.unmount();

        const onClose = vi.fn();
        rendered = renderView('server.subuserForm', {
            themes,
            model: formModel({ failed: true }),
            input: { onClose },
        });
        const dialog = screen.getByRole('dialog', { name: 'Add subuser to server' });
        expect(within(dialog).getByRole('alert').textContent).toBe(failure);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
