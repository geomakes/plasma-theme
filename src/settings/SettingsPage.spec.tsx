import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import {
    defineTheme,
    type ServerDebugModel,
    type ServerReinstallModel,
    type ServerRenameModel,
    type ServerSftpModel,
} from '@pterodactyl/sdk/theme';
import { deferred } from '../activity/testSupport';
import { setProviderConfig } from '../core/configStore';
import { resetTestLocale, setTestLocale } from '../files/testI18n';
import { settingsViews } from './index';

vi.mock('../i18n', async () => {
    const { useTestT, intlLocale } = await import('../files/testI18n');
    return { useT: (group: string) => useTestT(group), intlLocale };
});

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
interface PanelHost {
    server: { attributes: { name: string } } | undefined;
    permissions: readonly string[];
    readonly listeners: Set<() => void>;
}

const host = vi.hoisted((): PanelHost => ({ server: undefined, permissions: [], listeners: new Set() }));

vi.mock('@pterodactyl/sdk', async (importOriginal) => {
    const { useSyncExternalStore } = await import('react');
    const subscribe = (listener: () => void) => {
        host.listeners.add(listener);

        return () => host.listeners.delete(listener);
    };

    return {
        ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
        toast,
        useCurrentServer: () => host.server,
        useServerPermission: (permission: string) =>
            useSyncExternalStore(subscribe, () => host.permissions.includes(permission)),
    };
});

const themes = [defineTheme({ views: settingsViews })];
let rendered: RenderedView | undefined;

beforeAll(async () => {
    await preloadTheme(themes);
});

beforeEach(() => {
    resetTestLocale();
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
    setProviderConfig({});
    host.server = undefined;
    host.permissions = [];
    toast.success.mockClear();
});

const validateName = (name: string): string | undefined => (name.length >= 1 ? undefined : 'Required');

function renameModel(overrides: Partial<ServerRenameModel> = {}): ServerRenameModel {
    return {
        allowed: true,
        values: { name: 'Survival', description: 'The main survival world.' },
        validateName,
        save: async () => true,
        ...overrides,
    };
}

function sftpModel(overrides: Partial<ServerSftpModel> = {}): ServerSftpModel {
    return { allowed: true, ip: '203.0.113.10', port: 2022, username: 'alex.a1b2c3d4', ...overrides };
}

function reinstallModel(overrides: Partial<ServerReinstallModel> = {}): ServerReinstallModel {
    return { allowed: true, unavailable: null, reinstall: async () => true, ...overrides };
}

const debugModel: ServerDebugModel = { node: 'Node 1', uuid: '11111111-1111-4111-8111-111111111111' };

describe('page.server.settings', () => {
    test('renders the header, the tabs and the general panel with the server information', () => {
        rendered = renderView('page.server.settings', { themes });

        expect(screen.getByRole('heading', { level: 1, name: 'Server settings' })).not.toBeNull();
        expect(screen.getByRole('tablist', { name: 'Settings sections' })).not.toBeNull();
        const tabs = screen.getAllByRole('tab');
        expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['General', 'SFTP access', 'Danger zone']);
        expect(screen.getByRole('tab', { name: 'General' }).getAttribute('aria-selected')).toBe('true');
        expect(screen.queryByRole('tab', { name: 'Macros' })).toBeNull();

        expect(screen.getByRole('heading', { name: 'Server details' })).not.toBeNull();
        expect(screen.getByLabelText('Server name')).toHaveProperty('value', 'Survival');
        expect(screen.getByLabelText('Description')).toHaveProperty('value', 'The main survival world.');
        expect(screen.getByRole('button', { name: 'Save' })).not.toBeNull();

        expect(screen.getByRole('heading', { name: 'Server information' })).not.toBeNull();
        expect(screen.getByText('Node 1')).not.toBeNull();
        expect(screen.getByText('11111111-1111-4111-8111-111111111111')).not.toBeNull();
        expect(document.title).toBe('Server settings');
    });

    test('switches panels with click and with the keyboard, keeping one active tab', () => {
        rendered = renderView('page.server.settings', { themes });

        fireEvent.click(screen.getByRole('tab', { name: 'SFTP access' }));
        expect(screen.getByRole('tab', { name: 'SFTP access' }).getAttribute('aria-selected')).toBe('true');
        expect(screen.getByRole('heading', { name: 'Connection details' })).not.toBeNull();
        expect(screen.getByText('sftp://203.0.113.10:2022')).not.toBeNull();
        expect(screen.getByText('alex.a1b2c3d4')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Copy SFTP address' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Copy SFTP username' })).not.toBeNull();
        const connect = screen.getByRole('link', {
            name: 'Open an SFTP connection to alex.a1b2c3d4@203.0.113.10:2022',
        });
        expect(connect.getAttribute('href')).toBe('sftp://alex.a1b2c3d4@203.0.113.10:2022');
        expect(screen.queryByRole('heading', { name: 'Server details' })).toBeNull();

        fireEvent.keyDown(screen.getByRole('tab', { name: 'SFTP access' }), { key: 'ArrowRight' });
        expect(screen.getByRole('tab', { name: 'Danger zone' }).getAttribute('aria-selected')).toBe('true');
        expect(screen.getByRole('heading', { name: 'Danger zone' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Reinstall server' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Reinstall server' })).not.toBeNull();
    });

    test('the danger tab asks for the typed confirmation before reinstalling', async () => {
        rendered = renderView('page.server.settings', { themes });
        fireEvent.click(screen.getByRole('tab', { name: 'Danger zone' }));
        fireEvent.click(screen.getByRole('button', { name: 'Reinstall server' }));

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Reinstall this server?')).not.toBeNull();
        expect(dialog.querySelector('label')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
            'Type REINSTALL to confirm the reinstall.'
        );
        const confirm = within(dialog).getByRole('button', { name: 'Reinstall server' });
        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.change(within(dialog).getByLabelText(/to confirm/), { target: { value: 'REINSTALL' } });
        expect(confirm).toHaveProperty('disabled', false);
        fireEvent.click(confirm);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('renders the settings page in Spanish', async () => {
        setTestLocale('es');
        rendered = renderView('page.server.settings', { themes });

        expect(screen.getByRole('heading', { level: 1, name: 'Configuración del servidor' })).not.toBeNull();
        expect(screen.getAllByRole('tab').map((tab) => tab.textContent?.trim())).toEqual([
            'General',
            'Acceso SFTP',
            'Zona de peligro',
        ]);
        expect(screen.getByLabelText('Nombre del servidor')).toHaveProperty('value', 'Survival');
        expect(screen.getByRole('button', { name: 'Guardar' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Información del servidor' })).not.toBeNull();
        expect(document.title).toBe('Configuración del servidor');

        fireEvent.click(screen.getByRole('tab', { name: 'Zona de peligro' }));
        fireEvent.click(screen.getByRole('button', { name: 'Reinstalar servidor' }));
        const dialog = await screen.findByRole('dialog');
        expect(dialog.querySelector('label')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
            'Escribe REINSTALL para confirmar la reinstalación.'
        );
        expect(within(dialog).getByRole('button', { name: 'Cancelar' })).not.toBeNull();
    });

    test('draws the configured copyright footer below the page', () => {
        setProviderConfig({ copyright_text: 'Plasma © 2026' });
        rendered = renderView('page.server.settings', { themes });

        const footer = rendered.container.querySelector('footer');
        expect(footer?.textContent).toBe('Plasma © 2026');
        expect(footer?.className).toContain('mt-auto');
    });
});

describe('server.rename', () => {
    test('saves the trimmed name and the description through the model', async () => {
        const save = vi.fn().mockResolvedValue(true);
        rendered = renderView('server.rename', { themes, model: renameModel({ save }) });

        fireEvent.change(screen.getByLabelText('Server name'), { target: { value: '  Creative  ' } });
        fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'A creative world.' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        await waitFor(() => expect(save).toHaveBeenCalledWith({ name: 'Creative', description: 'A creative world.' }));
    });

    test('validates an empty name before calling save', async () => {
        const save = vi.fn().mockResolvedValue(true);
        rendered = renderView('server.rename', { themes, model: renameModel({ save }) });

        fireEvent.change(screen.getByLabelText('Server name'), { target: { value: '   ' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        expect((await screen.findByRole('alert')).textContent).toBe('Enter a server name.');
        expect(screen.getByLabelText('Server name').getAttribute('aria-invalid')).toBe('true');
        expect(save).not.toHaveBeenCalled();
    });

    test('keeps the form and reports a refused save', async () => {
        const save = vi.fn().mockResolvedValue(false);
        rendered = renderView('server.rename', { themes, model: renameModel({ save }) });

        fireEvent.change(screen.getByLabelText('Server name'), { target: { value: 'Other' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        expect((await screen.findByRole('alert')).textContent).toBe('The server details could not be saved.');
        expect(screen.getByLabelText('Server name')).toHaveProperty('value', 'Other');
    });

    test('renders nothing without the rename permission', () => {
        rendered = renderView('server.rename', { themes, model: renameModel({ allowed: false }) });
        expect(rendered.container.textContent).toBe('');
    });
});

describe('server.debug', () => {
    test('shows the node, the server ID and a copy action', () => {
        rendered = renderView('server.debug', { themes, model: debugModel });

        expect(screen.getByRole('heading', { name: 'Server information' })).not.toBeNull();
        expect(screen.getByText('Node 1')).not.toBeNull();
        expect(screen.getByText('11111111-1111-4111-8111-111111111111')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Copy server ID' })).not.toBeNull();
    });
});

describe('server.sftp', () => {
    test('brackets an IPv6 host and links the SFTP client to the username', () => {
        rendered = renderView('server.sftp', { themes, model: sftpModel({ ip: '2001:db8::10' }) });

        expect(screen.getByText('sftp://[2001:db8::10]:2022')).not.toBeNull();
        const connect = screen.getByRole('link', {
            name: 'Open an SFTP connection to alex.a1b2c3d4@[2001:db8::10]:2022',
        });
        expect(connect.getAttribute('href')).toBe('sftp://alex.a1b2c3d4@[2001:db8::10]:2022');
        expect(
            screen.getByText('Your SFTP password is the same as the password you use to sign in to the panel.')
        ).not.toBeNull();
    });

    test('renders nothing without the SFTP permission', () => {
        rendered = renderView('server.sftp', { themes, fixture: 'denied' });
        expect(rendered.container.textContent).toBe('');
    });
});

describe('server.reinstall', () => {
    test('requires typing REINSTALL exactly, then calls the model and closes', async () => {
        const reinstall = vi.fn().mockResolvedValue(true);
        rendered = renderView('server.reinstall', { themes, model: reinstallModel({ reinstall }) });

        expect(screen.getByRole('heading', { name: 'Danger zone' })).not.toBeNull();
        expect(screen.getByText('Configuration files may be overwritten.')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Reinstall server' }));

        const dialog = await screen.findByRole('dialog');
        const confirm = within(dialog).getByRole('button', { name: 'Reinstall server' });
        expect(confirm).toHaveProperty('disabled', true);

        const input = within(dialog).getByLabelText(/to confirm/);
        fireEvent.change(input, { target: { value: 'reinstall' } });
        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.change(input, { target: { value: 'REINSTALL ' } });
        expect(confirm).toHaveProperty('disabled', true);
        fireEvent.change(input, { target: { value: 'REINSTALL' } });
        expect(confirm).toHaveProperty('disabled', false);

        fireEvent.click(confirm);
        await waitFor(() => expect(reinstall).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('keeps the dialog open with the reason when the reinstall is refused', async () => {
        const reinstall = vi.fn().mockResolvedValue(false);
        rendered = renderView('server.reinstall', { themes, model: reinstallModel({ reinstall }) });

        fireEvent.click(screen.getByRole('button', { name: 'Reinstall server' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByLabelText(/to confirm/), { target: { value: 'REINSTALL' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Reinstall server' }));

        expect((await within(dialog).findByRole('alert')).textContent).toBe('The reinstall could not be started.');
        expect(screen.getByRole('dialog')).not.toBeNull();
    });

    test('an unavailable install script explains why and disables the action', () => {
        rendered = renderView('server.reinstall', {
            themes,
            model: reinstallModel({ unavailable: 'The install script was skipped for this server.' }),
        });

        expect(screen.getByText(/Reinstallation is unavailable:/)).not.toBeNull();
        expect(screen.getByText(/The install script was skipped for this server\./)).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Reinstall server' })).toHaveProperty('disabled', true);
    });

    test('renders nothing without the reinstall permission', () => {
        rendered = renderView('server.reinstall', { themes, fixture: 'denied' });
        expect(rendered.container.textContent).toBe('');
    });
});

const button = (name: string, scope: HTMLElement = document.body) => within(scope).getByRole('button', { name });

async function click(element: HTMLElement): Promise<void> {
    await act(async () => {
        fireEvent.click(element);
    });
}

describe('settings sections of a server', () => {
    const tabNames = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

    test.each([
        [[], ['General']],
        [['file.sftp'], ['General', 'SFTP access']],
        [['settings.reinstall'], ['General', 'Danger zone']],
        [
            ['file.sftp', 'settings.reinstall'],
            ['General', 'SFTP access', 'Danger zone'],
        ],
    ])('the permissions %j give the sections %j', (permissions, expected) => {
        host.server = { attributes: { name: 'Survival' } };
        host.permissions = permissions;
        rendered = renderView('page.server.settings', { themes });

        expect(tabNames()).toEqual(expected);
        expect(document.title).toBe('Survival | Server settings');
    });

    test('losing the permission of the open section leads back to General', () => {
        host.server = { attributes: { name: 'Survival' } };
        host.permissions = ['file.sftp', 'settings.reinstall'];
        rendered = renderView('page.server.settings', { themes });
        fireEvent.click(screen.getByRole('tab', { name: 'Danger zone' }));
        expect(screen.getByRole('tabpanel', { name: 'Danger zone' })).not.toBeNull();

        act(() => {
            host.permissions = [];
            host.listeners.forEach((listener) => listener());
        });
        expect(tabNames()).toEqual(['General']);
        expect(screen.getByRole('tab', { name: 'General' }).getAttribute('aria-selected')).toBe('true');
        expect(screen.getByRole('tabpanel', { name: 'General' })).not.toBeNull();
    });

    test.each([
        ['General', 'ArrowRight', 'SFTP access'],
        ['General', 'ArrowLeft', 'Danger zone'],
        ['Danger zone', 'ArrowRight', 'General'],
        ['Danger zone', 'ArrowLeft', 'SFTP access'],
        ['Danger zone', 'Home', 'General'],
        ['General', 'End', 'Danger zone'],
    ])('from %s, %s selects and focuses %s', (from, key, to) => {
        rendered = renderView('page.server.settings', { themes });
        fireEvent.click(screen.getByRole('tab', { name: from }));
        const notPrevented = fireEvent.keyDown(screen.getByRole('tab', { name: from }), { key });

        const target = screen.getByRole('tab', { name: to });
        expect(target.getAttribute('aria-selected')).toBe('true');
        expect(document.activeElement).toBe(target);
        expect(notPrevented).toBe(false);
        expect(screen.getAllByRole('tab').filter((tab) => tab.tabIndex === 0)).toEqual([target]);
    });

    test('other keys keep the section and their own behaviour', () => {
        rendered = renderView('page.server.settings', { themes });
        const general = screen.getByRole('tab', { name: 'General' });
        expect(fireEvent.keyDown(general, { key: 'Tab' })).toBe(true);
        expect(general.getAttribute('aria-selected')).toBe('true');
    });
});

describe('saving the server details', () => {
    const name = () => screen.getByLabelText('Server name');
    const show = (overrides: Partial<ServerRenameModel>) => {
        rendered = renderView('server.rename', { themes, model: renameModel(overrides) });
    };

    test('confirms a save', async () => {
        show({});
        await click(button('Save'));
        expect(toast.success).toHaveBeenCalledWith('Server details saved.');
        expect(screen.queryByRole('alert')).toBeNull();
    });

    test('a name the panel does not accept is refused, and editing clears the message', async () => {
        const save = vi.fn(async () => true);
        show({ save, validateName: (value) => (value === 'Survival' ? 'taken' : undefined) });

        await click(button('Save'));
        expect(save).not.toHaveBeenCalled();
        expect(screen.getByRole('alert').id).toBe(name().getAttribute('aria-describedby'));
        fireEvent.change(name(), { target: { value: 'Creative' } });
        expect(screen.queryByRole('alert')).toBeNull();
        expect(name().getAttribute('aria-invalid')).toBe('false');
    });

    test('shows the reason of a failed save until the form is edited', async () => {
        show({ save: async () => Promise.reject(new Error('The name is reserved.')) });

        await click(button('Save'));
        expect(screen.getByRole('alert').textContent).toBe('The name is reserved.');
        expect(toast.success).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Another' } });
        expect(screen.queryByRole('alert')).toBeNull();
    });

    test('is locked while it saves and sent once', async () => {
        const request = deferred<boolean>();
        const save = vi.fn(() => request.promise);
        show({ save });

        await click(button('Save'));
        const saving = document.querySelector('button[type="submit"]')!;
        expect(saving).toHaveProperty('disabled', true);
        expect(saving.getAttribute('aria-busy')).toBe('true');
        expect(name()).toHaveProperty('disabled', true);
        fireEvent.submit(document.querySelector('form')!);
        expect(save).toHaveBeenCalledTimes(1);

        await act(async () => request.resolve(true));
        expect(button('Save')).toHaveProperty('disabled', false);
    });
});

describe('running a reinstall', () => {
    async function start(reinstall: ServerReinstallModel['reinstall']): Promise<HTMLElement> {
        rendered = renderView('server.reinstall', { themes, model: reinstallModel({ reinstall }) });

        return confirmReinstall();
    }

    async function confirmReinstall(): Promise<HTMLElement> {
        fireEvent.click(button('Reinstall server'));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByLabelText(/to confirm/), { target: { value: 'REINSTALL' } });
        await click(button('Reinstall server', dialog));

        return dialog;
    }

    const dialogClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    test('confirms the start', async () => {
        await start(async () => true);
        await dialogClosed();
        expect(toast.success).toHaveBeenCalledWith('Reinstallation started.');
    });

    test('shows the reason of a failure and forgets it when the dialog is reopened', async () => {
        const dialog = await start(async () => Promise.reject(new Error('The node is offline.')));
        expect(within(dialog).getByRole('alert').textContent).toBe('The node is offline.');
        expect(toast.success).not.toHaveBeenCalled();

        fireEvent.click(button('Cancel', dialog));
        await dialogClosed();
        fireEvent.click(button('Reinstall server'));
        expect(within(await screen.findByRole('dialog')).queryByRole('alert')).toBeNull();
    });

    test('a second try drops the previous reason while it runs', async () => {
        const second = deferred<boolean>();
        const reinstall = vi.fn(() => second.promise);
        reinstall.mockResolvedValueOnce(false);
        const dialog = await start(reinstall);
        expect(within(dialog).getByRole('alert')).not.toBeNull();

        await click(button('Reinstall server', dialog));
        expect(within(dialog).queryByRole('alert')).toBeNull();
        expect(button('Cancel', dialog)).toHaveProperty('disabled', true);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeNull();

        await act(async () => second.resolve(true));
        await dialogClosed();
        expect(reinstall).toHaveBeenCalledTimes(2);
    });
});
