import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import {
    defineTheme,
    type StartupCommandModel,
    type StartupImageModel,
    type StartupVariable,
    type StartupVariablesModel,
} from '@pterodactyl/sdk/theme';
import { deferred } from '../activity/testSupport';
import { setProviderConfig } from '../core/configStore';
import { resetThemeOverlay, setThemeSettingsPreview } from '../core/themeOverlay';
import { resetTestLocale, setTestLocale } from '../files/testI18n';
import { startupViews } from './index';

vi.mock('../i18n', async () => {
    const { useTestT, intlLocale } = await import('../files/testI18n');
    return { useT: (group: string) => useTestT(group), intlLocale };
});

const themes = [defineTheme({ views: startupViews })];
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
    resetThemeOverlay();
});

const resolved = async () => undefined;

function imageModel(overrides: Partial<StartupImageModel> = {}): StartupImageModel {
    return {
        image: 'ghcr.io/pterodactyl/yolks:java_21',
        images: [
            { label: 'Java 21', value: 'ghcr.io/pterodactyl/yolks:java_21' },
            { label: 'Java 17', value: 'ghcr.io/pterodactyl/yolks:java_17' },
        ],
        custom: false,
        allowed: true,
        pending: false,
        select: resolved,
        ...overrides,
    };
}

function variable(options: Partial<StartupVariable> & Pick<StartupVariable, 'key' | 'name'>): StartupVariable {
    return {
        description: '',
        value: '',
        defaultValue: '',
        editable: true,
        control: { kind: 'text' },
        ...options,
    };
}

const VARIABLES: readonly StartupVariable[] = [
    variable({
        key: 'SERVER_JARFILE',
        name: 'Server Jar File',
        description: 'The name of the server jarfile to run the server with.',
        value: 'server.jar',
        defaultValue: 'server.jar',
    }),
    variable({
        key: 'MINECRAFT_VERSION',
        name: 'Minecraft Version',
        description: 'The version of Minecraft to download.',
        value: 'latest',
        defaultValue: 'latest',
        control: { kind: 'select', options: ['latest', 'snapshot', '1.21.4'] },
    }),
    variable({
        key: 'AUTO_UPDATE',
        name: 'Auto Update',
        description: 'Update the server on every start.',
        value: '1',
        defaultValue: '0',
        control: { kind: 'switch', on: '1', off: '0' },
    }),
    variable({
        key: 'BUILD_NUMBER',
        name: 'Build Number',
        description: 'Set by the administrator.',
        value: '412',
        defaultValue: 'latest',
        editable: false,
    }),
];

function variablesModel(overrides: Partial<StartupVariablesModel> = {}): StartupVariablesModel {
    return { variables: VARIABLES, canEdit: true, update: resolved, ...overrides };
}

describe('page.server.startup', () => {
    test('renders the header, the egg form slot, command, image and variables', () => {
        rendered = renderView('page.server.startup', {
            themes,
            slots: {
                'server.startup.form': ({ data }) => <span>egg-form-{data.configuration.meta?.startup_command}</span>,
            },
        });

        expect(screen.getByRole('heading', { level: 1, name: 'Startup parameters' })).not.toBeNull();
        expect(screen.getByText('Configure the run command, the Java version and the egg variables.')).not.toBeNull();
        expect(screen.getByText('egg-form-java -Xms128M -Xmx2048M -jar server.jar nogui')).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Startup command' })).not.toBeNull();
        expect(screen.getByText('java -Xms128M -Xmx2048M -jar server.jar nogui')).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Docker image' })).not.toBeNull();
        expect(screen.getByLabelText('Runtime environment')).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Environment variables' })).not.toBeNull();
        expect(screen.getByLabelText('Server Jar File')).toHaveProperty('value', 'server.jar');
        expect(screen.getByLabelText('Minecraft Version')).toHaveProperty('value', 'latest');
        expect(screen.getByRole('switch', { name: 'Auto Update' })).not.toBeNull();
        // The command comes from the egg, so no dead Save/Reset controls are drawn.
        expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
        expect(screen.queryByRole('button', { name: /Reset/ })).toBeNull();
        expect(document.title).toBe('Startup parameters');
    });

    test('loading shows a busy skeleton and error shows a retry', () => {
        rendered = renderView('page.server.startup', { themes, fixture: 'loading' });
        expect(screen.getByRole('status', { name: 'Loading startup settings...' })).not.toBeNull();
        expect(screen.queryByRole('heading', { name: 'Startup command' })).toBeNull();

        rendered = renderView('page.server.startup', { themes, fixture: 'error' });
        expect(screen.getByRole('heading', { name: 'The startup settings could not be loaded' })).not.toBeNull();
        expect(screen.getByText('Request failed with status code 500.')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Try again' })).not.toBeNull();
    });

    test('renders the Spanish copy', () => {
        setTestLocale('es');
        rendered = renderView('page.server.startup', { themes });

        expect(screen.getByRole('heading', { level: 1, name: 'Parámetros de arranque' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Comando de arranque' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Imagen Docker' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Variables de entorno' })).not.toBeNull();
        expect(document.title).toBe('Parámetros de arranque');
    });

    test('draws the configured copyright footer in every state', () => {
        setProviderConfig({ copyright_text: 'Plasma © 2026' });

        rendered = renderView('page.server.startup', { themes });
        expect(rendered.container.querySelector('footer')?.textContent).toBe('Plasma © 2026');

        rendered = renderView('page.server.startup', { themes, fixture: 'error' });
        expect(rendered.container.querySelector('footer')?.textContent).toBe('Plasma © 2026');

        rendered = renderView('page.server.startup', { themes, fixture: 'loading' });
        expect(rendered.container.querySelector('footer')?.textContent).toBe('Plasma © 2026');
    });
});

describe('server.startup.command', () => {
    test('shows the resolved command read-only with a copy action', () => {
        const model: StartupCommandModel = { command: 'java -jar {{SERVER_JARFILE}}' };
        rendered = renderView('server.startup.command', { themes, model });

        expect(screen.getByText('java -jar {{SERVER_JARFILE}}')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Copy startup command' })).not.toBeNull();
        expect(screen.getByText(/Dynamic variables such as/)).not.toBeNull();
    });

    test('explains when no startup command is available', () => {
        rendered = renderView('server.startup.command', { themes, model: { command: null } });
        expect(screen.getByText('No startup command is available for this server.')).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Copy startup command' })).toBeNull();
    });
});

describe('server.startup.image', () => {
    test('switches the image through a select when the egg offers several', () => {
        const select = vi.fn(resolved);
        rendered = renderView('server.startup.image', { themes, model: imageModel({ select }) });

        const field = screen.getByLabelText('Runtime environment');
        expect(field).toHaveProperty('value', 'ghcr.io/pterodactyl/yolks:java_21');
        fireEvent.change(field, { target: { value: 'ghcr.io/pterodactyl/yolks:java_17' } });
        expect(select).toHaveBeenCalledWith('ghcr.io/pterodactyl/yolks:java_17');
    });

    test('disables the select while a switch is pending and says so', () => {
        rendered = renderView('server.startup.image', { themes, model: imageModel({ pending: true }) });
        expect(screen.getByLabelText('Runtime environment')).toHaveProperty('disabled', true);
        expect(screen.getByRole('status').textContent).toContain('Switching the Docker image...');
    });

    test('shows a custom administrator image read-only with the reason', () => {
        rendered = renderView('server.startup.image', {
            themes,
            model: imageModel({ image: 'ghcr.io/example/custom:latest', custom: true }),
        });

        const field = screen.getByLabelText('Runtime environment');
        expect(field).toHaveProperty('value', 'ghcr.io/example/custom:latest');
        expect(field).toHaveProperty('readOnly', true);
        expect(
            screen.getByText("This server's Docker image was set by an administrator and cannot be changed here.")
        ).not.toBeNull();
    });

    test('without the docker-image permission the image is read-only and explains why', () => {
        rendered = renderView('server.startup.image', { themes, model: imageModel({ allowed: false }) });
        expect(screen.queryByRole('combobox')).toBeNull();
        expect(screen.getByLabelText('Runtime environment')).toHaveProperty('readOnly', true);
        expect(screen.getByText('You do not have permission to change the Docker image.')).not.toBeNull();
    });

    test('a single egg image is read-only without an error note', () => {
        rendered = renderView('server.startup.image', {
            themes,
            model: imageModel({ images: [{ label: 'Java 21', value: 'ghcr.io/pterodactyl/yolks:java_21' }] }),
        });
        expect(screen.queryByRole('combobox')).toBeNull();
        expect(screen.getByText(/restart with the new Docker image/)).not.toBeNull();
        expect(screen.queryByText(/cannot be changed here/)).toBeNull();
    });
});

describe('server.startup.variables', () => {
    test('renders text, select and switch controls with their current values', () => {
        rendered = renderView('server.startup.variables', { themes, model: variablesModel() });

        expect(screen.getByLabelText('Server Jar File')).toHaveProperty('value', 'server.jar');
        expect(screen.getByLabelText('Minecraft Version')).toHaveProperty('value', 'latest');
        expect(screen.getByRole('switch', { name: 'Auto Update' }).getAttribute('aria-checked')).toBe('true');
        expect(screen.queryByRole('switch', { name: 'Build Number' })).toBeNull();
        expect(screen.getByText('Read only')).not.toBeNull();
    });

    test('saves debounced text edits on blur and select/switch changes at once', async () => {
        const update = vi.fn(resolved);
        rendered = renderView('server.startup.variables', { themes, model: variablesModel({ update }) });

        const jar = screen.getByLabelText('Server Jar File');
        fireEvent.change(jar, { target: { value: 'custom.jar' } });
        fireEvent.blur(jar);
        await waitFor(() => expect(update).toHaveBeenCalledWith('SERVER_JARFILE', 'custom.jar'));
        await waitFor(() => expect(screen.getByText('Saved')).not.toBeNull());

        fireEvent.change(screen.getByLabelText('Minecraft Version'), { target: { value: 'snapshot' } });
        expect(update).toHaveBeenCalledWith('MINECRAFT_VERSION', 'snapshot');

        fireEvent.click(screen.getByRole('switch', { name: 'Auto Update' }));
        expect(update).toHaveBeenCalledWith('AUTO_UPDATE', '0');
        await waitFor(() => expect(screen.getAllByText('Saved')).toHaveLength(3));
    });

    test('keeps the draft and shows the failure when a save is rejected', async () => {
        const update = vi.fn().mockRejectedValueOnce(new Error('The value is not valid.'));
        rendered = renderView('server.startup.variables', { themes, model: variablesModel({ update }) });

        const jar = screen.getByLabelText('Server Jar File');
        fireEvent.change(jar, { target: { value: 'bad.jar' } });
        fireEvent.blur(jar);

        expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'The value is not valid.');
        expect(jar).toHaveProperty('value', 'bad.jar');
    });

    test('read-only accounts see the note and cannot edit anything', () => {
        rendered = renderView('server.startup.variables', { themes, model: variablesModel({ canEdit: false }) });

        expect(screen.getByText('Your account can view these values but cannot change them.')).not.toBeNull();
        expect(screen.getByLabelText('Server Jar File')).toHaveProperty('readOnly', true);
        expect(screen.getByLabelText('Minecraft Version')).toHaveProperty('disabled', true);
        const toggle = screen.getByRole('switch', { name: 'Auto Update' });
        expect(toggle.hasAttribute('data-disabled') || toggle.getAttribute('aria-disabled') === 'true').toBe(true);
    });

    test('an egg without variables shows the empty state', () => {
        rendered = renderView('server.startup.variables', { themes, model: variablesModel({ variables: [] }) });

        expect(screen.getByRole('heading', { name: 'No variables' })).not.toBeNull();
        expect(screen.getByText("This server doesn't have any startup variables to configure.")).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Environment variables' })).not.toBeNull();
    });
});

describe('saving a startup variable', () => {
    const show = (update: StartupVariablesModel['update'], variables = VARIABLES) => {
        rendered = renderView('server.startup.variables', { themes, model: variablesModel({ update, variables }) });
    };
    const statuses = () => screen.queryAllByRole('status').map((status) => status.textContent);
    const toggle = () => screen.getByRole('switch', { name: 'Auto Update' });

    test('says that it is saving until the panel answers', async () => {
        const request = deferred<undefined>();
        show(() => request.promise);

        fireEvent.click(toggle());
        expect(statuses()).toEqual(['Saving...']);
        await act(async () => request.resolve(undefined));
        expect(statuses()).toEqual(['Saved']);
        // The model still holds the old value here: the saved draft is dropped in its favour.
        expect(toggle().getAttribute('aria-checked')).toBe('true');
    });

    test('a switch sends the value of each side', async () => {
        const update = vi.fn(resolved);
        show(update, [variable({ ...VARIABLES[2]!, value: '0' })]);

        await act(async () => {
            fireEvent.click(toggle());
        });
        expect(update.mock.calls).toEqual([['AUTO_UPDATE', '1']]);
    });

    test('typing is saved once, half a second after the last key', async () => {
        vi.useFakeTimers();
        try {
            const update = vi.fn(resolved);
            show(update);
            const jar = screen.getByLabelText('Server Jar File');
            fireEvent.change(jar, { target: { value: 'pa' } });
            await act(() => vi.advanceTimersByTimeAsync(400));
            fireEvent.change(jar, { target: { value: 'paper.jar' } });
            await act(() => vi.advanceTimersByTimeAsync(499));
            expect(update).not.toHaveBeenCalled();
            await act(() => vi.advanceTimersByTimeAsync(1));
            expect(update.mock.calls).toEqual([['SERVER_JARFILE', 'paper.jar']]);
        } finally {
            vi.useRealTimers();
        }
    });

    test('text typed while an earlier value saves is kept', async () => {
        const request = deferred<undefined>();
        show(() => request.promise);
        const jar = screen.getByLabelText('Server Jar File');

        fireEvent.change(jar, { target: { value: 'first.jar' } });
        fireEvent.blur(jar);
        fireEvent.change(jar, { target: { value: 'second.jar' } });
        await act(async () => request.resolve(undefined));
        expect(jar).toHaveProperty('value', 'second.jar');
    });

    test('a new choice clears the error of the last one', async () => {
        const update = vi.fn(resolved);
        update.mockRejectedValueOnce(new Error('The value is not valid.'));
        show(update);
        const version = screen.getByLabelText('Minecraft Version');

        fireEvent.change(version, { target: { value: 'snapshot' } });
        await screen.findByRole('alert');
        expect(version).toHaveProperty('value', 'snapshot');
        await act(async () => {
            fireEvent.change(version, { target: { value: '1.21.4' } });
        });
        expect(screen.queryByRole('alert')).toBeNull();
        expect(statuses()).toEqual(['Saved']);
    });

    test.each(['resolve', 'reject'] as const)('an answer after leaving the page is ignored (%s)', async (outcome) => {
        const request = deferred<undefined>();
        const problems = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        try {
            show(() => request.promise);
            fireEvent.click(toggle());
            rendered?.unmount();
            rendered = undefined;
            await act(async () =>
                outcome === 'resolve' ? request.resolve(undefined) : request.reject(new Error('500'))
            );
            expect(problems).not.toHaveBeenCalled();
        } finally {
            problems.mockRestore();
        }
    });

    test('a stored value outside the options stays selected', () => {
        show(resolved, [variable({ ...VARIABLES[1]!, value: '1.8.9' })]);
        const version = screen.getByLabelText('Minecraft Version') as HTMLSelectElement;
        expect(version.value).toBe('1.8.9');
        expect([...version.options].map((option) => option.value)).toEqual(['1.8.9', 'latest', 'snapshot', '1.21.4']);
    });

    test('an empty stored value adds no option', () => {
        show(resolved, [variable({ ...VARIABLES[1]!, value: '' })]);
        const version = screen.getByLabelText('Minecraft Version') as HTMLSelectElement;
        expect([...version.options].map((option) => option.value)).toEqual(['latest', 'snapshot', '1.21.4']);
    });

    test('a variable the egg locks is never sent, even when its field changes', async () => {
        const update = vi.fn(resolved);
        show(update);
        const build = screen.getByLabelText('Build Number');
        fireEvent.change(build, { target: { value: '500' } });
        fireEvent.blur(build);
        await act(async () => undefined);
        expect(update).not.toHaveBeenCalled();
        expect(build).toHaveProperty('value', '412');
    });

    test('the theme can lock every variable', () => {
        setThemeSettingsPreview({ allow_startup_variables: false });
        show(resolved);
        expect(screen.getByLabelText('Server Jar File')).toHaveProperty('readOnly', true);
        expect(screen.getByLabelText('Minecraft Version')).toHaveProperty('disabled', true);
    });
});

test('a rejected image switch keeps the current image selected', async () => {
    const select = vi.fn(async () => Promise.reject(new Error('500')));
    rendered = renderView('server.startup.image', { themes, model: imageModel({ select }) });

    const field = screen.getByLabelText('Runtime environment');
    await act(async () => {
        fireEvent.change(field, { target: { value: 'ghcr.io/pterodactyl/yolks:java_17' } });
    });
    expect(select).toHaveBeenCalledTimes(1);
    expect(field).toHaveProperty('value', 'ghcr.io/pterodactyl/yolks:java_21');
});
