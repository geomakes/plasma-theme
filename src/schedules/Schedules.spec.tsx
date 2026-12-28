import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { preloadTheme, renderView, type RenderedView } from '@pterodactyl/sdk/testing';
import {
    defineTheme,
    type ScheduleListModel,
    type ScheduleModel,
    type ScheduleSummary,
    type ScheduleTask,
    type ScheduleTaskForm,
    type ScheduleTasksModel,
} from '@pterodactyl/sdk/theme';
import { schedulesViews } from './index';
import { powerSignalLabel, taskActionLabel } from './taskLabels';
import { resetTestLocale, translate } from '../activity/testI18n';
import { deferred } from '../activity/testSupport';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('../activity/testI18n');
    return { useT: (group: string) => useTestT(group) };
});

const host = vi.hoisted((): { server: { attributes: { name: string; identifier: string } } | undefined } => ({
    server: undefined,
}));

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    useCurrentServer: () => host.server,
}));

const themes = [defineTheme({ views: schedulesViews })];
let rendered: RenderedView | undefined;

beforeAll(() => preloadTheme(themes));

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    resetTestLocale();
    host.server = undefined;
});

const schedule = (overrides: Partial<ScheduleSummary> = {}): ScheduleSummary => ({
    id: 1,
    name: 'Nightly restart',
    cron: { minute: '0', hour: '4', dayOfMonth: '*', month: '*', dayOfWeek: '*' },
    active: true,
    processing: false,
    onlyWhenOnline: true,
    lastRunAt: '2026-10-11T04:00:00Z',
    nextRunAt: '2026-10-12T04:00:00Z',
    ...overrides,
});

const defaults = {
    name: '',
    minute: '*/5',
    hour: '*',
    dayOfMonth: '*',
    month: '*',
    dayOfWeek: '*',
    enabled: true,
    onlyWhenOnline: true,
} as const;

function listModel(overrides: Partial<ScheduleListModel> = {}): ScheduleListModel {
    return {
        serverId: 'a1b2c3d4',
        schedules: [
            schedule(),
            schedule({
                id: 2,
                name: 'Hourly backup',
                cron: { minute: '0', hour: '*/1', dayOfMonth: '*', month: '*', dayOfWeek: '*' },
                processing: true,
            }),
            schedule({
                id: 3,
                name: 'Weekend event',
                active: false,
                lastRunAt: null,
                nextRunAt: null,
            }),
        ],
        loading: false,
        canCreate: true,
        canUpdate: true,
        defaults: { ...defaults },
        create: vi.fn(async () => true),
        ...overrides,
    };
}

const TASK_FORM: ScheduleTaskForm = {
    actions: [
        { value: 'command', label: 'Send command' },
        { value: 'power', label: 'Send power action' },
        { value: 'backup', label: 'Create backup' },
    ],
    powerSignals: [
        { value: 'start', label: 'Start the server' },
        { value: 'restart', label: 'Restart the server' },
        { value: 'stop', label: 'Stop the server' },
        { value: 'kill', label: 'Terminate the server' },
    ],
    values: (task) => ({
        action: task?.action ?? 'command',
        payload: task?.payload ?? '',
        timeOffset: task?.timeOffset ?? 0,
        continueOnFailure: task?.continueOnFailure ?? false,
    }),
    payloadFor: (action, task) => {
        if (action === (task?.action ?? 'command')) return task?.payload ?? '';
        return action === 'power' ? 'start' : '';
    },
    validateTimeOffset: (value) => (value === null ? 'required' : value < 0 || value > 900 ? 'range' : undefined),
    validatePayload: (action, payload) => (action !== 'command' || payload.length > 0 ? undefined : 'required'),
    validate: () => null,
};

function taskForm(limit: number): ScheduleTaskForm {
    return {
        ...TASK_FORM,
        validate: ({ action }) => (action === 'backup' && limit === 0 ? 'limit' : null),
    };
}

const taskList: readonly ScheduleTask[] = [
    {
        id: 1,
        sequence: 1,
        action: 'command',
        payload: 'say Restarting in 5 minutes',
        timeOffset: 0,
        continueOnFailure: true,
    },
    { id: 2, sequence: 2, action: 'backup', payload: '', timeOffset: 240, continueOnFailure: false },
    { id: 3, sequence: 3, action: 'power', payload: 'restart', timeOffset: 60, continueOnFailure: false },
];

function detailModel(overrides: Partial<ScheduleModel> = {}): ScheduleModel {
    const current = schedule();
    return {
        schedule: current,
        taskCount: 3,
        canUpdate: true,
        canDelete: true,
        values: {
            name: current.name,
            minute: current.cron.minute,
            hour: current.cron.hour,
            dayOfMonth: current.cron.dayOfMonth,
            month: current.cron.month,
            dayOfWeek: current.cron.dayOfWeek,
            enabled: current.active,
            onlyWhenOnline: current.onlyWhenOnline,
        },
        running: false,
        deleting: false,
        taskForm: taskForm(3),
        actions: {
            update: vi.fn(async () => true),
            run: vi.fn(async () => true),
            remove: vi.fn(async () => true),
            createTask: vi.fn(async () => true),
        },
        ...overrides,
    };
}

function tasksModel(overrides: Partial<ScheduleTasksModel> = {}): ScheduleTasksModel {
    return {
        tasks: taskList,
        canUpdate: true,
        deleting: false,
        form: taskForm(3),
        actions: {
            create: vi.fn(async () => true),
            update: vi.fn(async () => true),
            remove: vi.fn(async () => true),
        },
        ...overrides,
    };
}

describe('server.schedules', () => {
    test('renders each schedule with its cron fields, run times and state', () => {
        rendered = renderView('server.schedules', { themes, model: listModel() });

        expect(screen.getByRole('heading', { level: 1, name: 'Schedules' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Nightly restart' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'Hourly backup' })).not.toBeNull();
        expect(screen.getByText('Active')).not.toBeNull();
        expect(screen.getByText('Processing')).not.toBeNull();
        expect(screen.getByText('Inactive')).not.toBeNull();
        expect(screen.getByText('Never')).not.toBeNull();
        expect(screen.getByText('Not scheduled')).not.toBeNull();
        expect(rendered.container.querySelectorAll('time[datetime]')).toHaveLength(4);
        expect(screen.getAllByText('MIN')).toHaveLength(3);
        expect(screen.getByText('*/1')).not.toBeNull();
        const edit = screen.getByRole('link', { name: 'Edit Nightly restart' });
        expect(edit.getAttribute('href')).toBe('/server/a1b2c3d4/schedules/1');
    });

    test('expands and collapses the cron guide', () => {
        rendered = renderView('server.schedules', { themes, model: listModel() });
        const toggle = screen.getByRole('button', { name: 'Cron guide' });

        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByText('Every 5 units')).toBeNull();
        fireEvent.click(toggle);
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        expect(screen.getByText('Every 5 units')).not.toBeNull();
        expect(screen.getByText('Range (Mon-Fri)')).not.toBeNull();
    });

    test('creates a schedule from the dialog with all five cron fields', async () => {
        const create = vi.fn(async () => true);
        rendered = renderView('server.schedules', {
            themes,
            model: listModel({ create }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'New schedule' }));
        const dialog = await screen.findByRole('dialog');

        fireEvent.click(within(dialog).getByRole('button', { name: 'Create schedule' }));
        expect(create).not.toHaveBeenCalled();
        expect(within(dialog).getByText('A schedule name is required.')).not.toBeNull();

        fireEvent.change(within(dialog).getByLabelText('Schedule name'), { target: { value: 'Hourly backup' } });
        fireEvent.change(within(dialog).getByRole('textbox', { name: /^Minute/ }), { target: { value: '0' } });
        fireEvent.change(within(dialog).getByRole('textbox', { name: /^Hour/ }), { target: { value: '*/1' } });
        fireEvent.click(within(dialog).getByRole('switch', { name: /^Schedule enabled/ }));

        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Create schedule' }));
        });
        await waitFor(() =>
            expect(create).toHaveBeenCalledWith({
                name: 'Hourly backup',
                minute: '0',
                hour: '*/1',
                dayOfMonth: '*',
                month: '*',
                dayOfWeek: '*',
                enabled: false,
                onlyWhenOnline: true,
            })
        );
    });

    test('shows the empty state and hides create for a read-only viewer', () => {
        rendered = renderView('server.schedules', {
            themes,
            model: listModel({ schedules: [], canCreate: false, canUpdate: false }),
        });

        expect(screen.getByText('No schedules yet')).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'New schedule' })).toBeNull();
        expect(screen.queryByRole('link', { name: /Edit / })).toBeNull();
    });
});

describe('server.schedule', () => {
    test('renders the schedule header, cron boxes and run times', () => {
        rendered = renderView('server.schedule', { themes, model: detailModel() });

        expect(screen.getByRole('heading', { level: 1, name: 'Nightly restart' })).not.toBeNull();
        expect(screen.getByText('Active')).not.toBeNull();
        expect(screen.getByText('3 tasks')).not.toBeNull();
        expect(screen.getAllByText('MIN').length).toBeGreaterThan(0);
        expect(screen.getByRole('button', { name: 'Run now' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Edit schedule' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Delete schedule' })).not.toBeNull();
    });

    test('the active switch updates the schedule with its current values', async () => {
        const update = vi.fn(async () => true);
        rendered = renderView('server.schedule', {
            themes,
            model: detailModel({ actions: { ...detailModel().actions, update } }),
        });

        const toggle = screen.getByRole('switch', { name: 'Schedule enabled' });
        expect(toggle).toHaveProperty('checked', true);
        await act(async () => {
            fireEvent.click(toggle);
        });
        await waitFor(() =>
            expect(update).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'Nightly restart',
                    minute: '0',
                    hour: '4',
                    enabled: false,
                })
            )
        );
    });

    test('edits the schedule name through the shared dialog', async () => {
        const update = vi.fn(async () => true);
        rendered = renderView('server.schedule', {
            themes,
            model: detailModel({ actions: { ...detailModel().actions, update } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Edit schedule' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByLabelText('Schedule name')).toHaveProperty('value', 'Nightly restart');
        fireEvent.change(within(dialog).getByLabelText('Schedule name'), { target: { value: 'Renamed schedule' } });
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
        });
        await waitFor(() => expect(update).toHaveBeenCalledWith(expect.objectContaining({ name: 'Renamed schedule' })));
    });

    test('runs the schedule now and deletes it after confirmation', async () => {
        const run = vi.fn(async () => true);
        const remove = vi.fn(async () => true);
        rendered = renderView('server.schedule', {
            themes,
            model: detailModel({ actions: { ...detailModel().actions, run, remove } }),
        });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Run now' }));
        });
        await waitFor(() => expect(run).toHaveBeenCalledTimes(1));

        fireEvent.click(screen.getByRole('button', { name: 'Delete schedule' }));
        const dialog = await screen.findByRole('dialog');
        expect(remove).not.toHaveBeenCalled();
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Delete schedule' }));
        });
        await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
    });

    test('hides the edit, run, switch and delete controls for a read-only viewer', () => {
        rendered = renderView('server.schedule', {
            themes,
            model: detailModel({ canUpdate: false, canDelete: false }),
        });

        expect(screen.queryByRole('switch', { name: 'Schedule enabled' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Edit schedule' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Run now' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Delete schedule' })).toBeNull();
    });
});

describe('server.schedule.tasks', () => {
    test('lists the tasks in order with their action, payload, delay and failure behavior', () => {
        rendered = renderView('server.schedule.tasks', { themes, model: tasksModel() });

        expect(screen.getByRole('heading', { level: 2, name: 'Tasks' })).not.toBeNull();
        expect(screen.getByText('Send command')).not.toBeNull();
        expect(screen.getByText('Create backup')).not.toBeNull();
        expect(screen.getByText('Send power action')).not.toBeNull();
        expect(screen.getByText('say Restarting in 5 minutes')).not.toBeNull();
        expect(screen.getByText('240 s later')).not.toBeNull();
        expect(screen.getAllByText('Continues on failure')).toHaveLength(1);
        expect(screen.getAllByText('Stops on failure')).toHaveLength(2);
        expect(screen.getByRole('button', { name: 'Add task' })).not.toBeNull();
    });

    test('adds a command task from the dialog', async () => {
        const create = vi.fn(async () => true);
        rendered = renderView('server.schedule.tasks', {
            themes,
            model: tasksModel({ actions: { ...tasksModel().actions, create } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByLabelText('Action')).toHaveProperty('value', 'command');
        fireEvent.change(within(dialog).getByLabelText('Command'), { target: { value: 'say hello' } });
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Create task' }));
        });
        await waitFor(() =>
            expect(create).toHaveBeenCalledWith({
                action: 'command',
                payload: 'say hello',
                timeOffset: 0,
                continueOnFailure: false,
            })
        );
    });

    test('a power task takes its signal, delay and continue-on-failure from the form', async () => {
        const create = vi.fn(async () => true);
        rendered = renderView('server.schedule.tasks', {
            themes,
            model: tasksModel({ actions: { ...tasksModel().actions, create } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByLabelText('Action'), { target: { value: 'power' } });
        expect(within(dialog).getByLabelText('Power action')).toHaveProperty('value', 'start');
        fireEvent.change(within(dialog).getByLabelText('Power action'), { target: { value: 'restart' } });
        fireEvent.change(within(dialog).getByLabelText('Time offset (seconds)'), { target: { value: '30' } });
        fireEvent.click(within(dialog).getByRole('checkbox', { name: /^Continue on failure/ }));

        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Create task' }));
        });
        await waitFor(() =>
            expect(create).toHaveBeenCalledWith({
                action: 'power',
                payload: 'restart',
                timeOffset: 30,
                continueOnFailure: true,
            })
        );
    });

    test('a backup task is refused when the server backup limit is 0', async () => {
        const create = vi.fn(async () => true);
        rendered = renderView('server.schedule.tasks', {
            themes,
            model: tasksModel({
                form: taskForm(0),
                actions: { ...tasksModel().actions, create },
            }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByLabelText('Action'), { target: { value: 'backup' } });
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Create task' }));
        });

        expect(create).not.toHaveBeenCalled();
        expect(
            within(dialog).getByText("A backup task cannot be created because this server's backup limit is 0.")
        ).not.toBeNull();
    });

    test('edits an existing task with its current values', async () => {
        const update = vi.fn(async () => true);
        rendered = renderView('server.schedule.tasks', {
            themes,
            model: tasksModel({ actions: { ...tasksModel().actions, update } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Edit task 2' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByLabelText('Action')).toHaveProperty('value', 'backup');
        fireEvent.change(within(dialog).getByLabelText('Ignored files'), { target: { value: 'logs/*' } });
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Save task' }));
        });
        await waitFor(() =>
            expect(update).toHaveBeenCalledWith(2, {
                action: 'backup',
                payload: 'logs/*',
                timeOffset: 240,
                continueOnFailure: false,
            })
        );
    });

    test('deletes a task only after confirmation', async () => {
        const remove = vi.fn(async () => true);
        rendered = renderView('server.schedule.tasks', {
            themes,
            model: tasksModel({ actions: { ...tasksModel().actions, remove } }),
        });

        fireEvent.click(screen.getByRole('button', { name: 'Delete task 2' }));
        const dialog = await screen.findByRole('dialog');
        expect(remove).not.toHaveBeenCalled();
        await act(async () => {
            fireEvent.click(within(dialog).getByRole('button', { name: 'Delete task' }));
        });
        await waitFor(() => expect(remove).toHaveBeenCalledWith(2));
    });

    test('hides every task mutation for a read-only viewer', () => {
        rendered = renderView('server.schedule.tasks', {
            themes,
            model: tasksModel({ canUpdate: false }),
        });

        expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Edit task/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Delete task/ })).toBeNull();
    });
});

describe('pages of the schedules area', () => {
    test('the list page shows its heading and skeleton while loading', () => {
        rendered = renderView('page.server.schedules', { themes, fixture: 'loading' });

        expect(screen.getByRole('heading', { level: 1, name: 'Schedules' })).not.toBeNull();
        expect(screen.getByRole('status', { name: 'Loading schedules' })).not.toBeNull();
    });

    test('the detail page composes the schedule block and the tasks block', () => {
        rendered = renderView('page.server.schedules.detail', { themes, fixture: 'default' });

        expect(screen.getByRole('heading', { level: 1, name: 'Nightly restart' })).not.toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Tasks' })).not.toBeNull();
        expect(screen.getByText('say Restarting in 5 minutes')).not.toBeNull();
    });
});

describe('page states of the schedules area', () => {
    const loaded = { loading: false, error: null, retry: vi.fn() };

    test('the list page shows the schedules once loaded', () => {
        rendered = renderView('page.server.schedules', { themes, model: loaded });

        expect(screen.getByRole('region', { name: 'Server schedules' })).not.toBeNull();
        expect(screen.queryByRole('status', { name: 'Loading schedules' })).toBeNull();
        expect(document.title).toBe('Schedules');
    });

    test('the detail page announces that it is loading', () => {
        rendered = renderView('page.server.schedules.detail', { themes, model: { ...loaded, loading: true } });

        expect(screen.getAllByRole('status').map((status) => status.textContent)).toContain('Loading schedules');
        expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    });

    test.each(['page.server.schedules', 'page.server.schedules.detail'] as const)(
        '%s shows the failure with a retry',
        (view) => {
            const retry = vi.fn();
            rendered = renderView(view, {
                themes,
                model: { loading: false, error: 'Request failed with status code 500.', retry },
            });

            expect(screen.getByRole('alert').textContent).toContain('Request failed with status code 500.');
            expect(screen.queryByRole('region', { name: 'Server schedules' })).toBeNull();
            fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
            expect(retry).toHaveBeenCalledTimes(1);
        }
    );
});

const failing = () => vi.fn(async () => Promise.reject(new Error('500')));
const button = (name: string, scope: HTMLElement = document.body) => within(scope).getByRole('button', { name });

async function click(element: HTMLElement): Promise<void> {
    await act(async () => {
        fireEvent.click(element);
    });
}

async function openDialog(trigger: string): Promise<HTMLElement> {
    fireEvent.click(screen.getAllByRole('button', { name: trigger })[0]!);

    return screen.findByRole('dialog');
}

const dialogClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

describe('the schedule list', () => {
    test('gives each state its own tone, processing before active', () => {
        rendered = renderView('server.schedules', { themes, model: listModel() });

        expect(screen.getByText('Processing').className).toContain('text-light-warning');
        expect(screen.getByText('Active').className).toContain('text-light-success');
        expect(screen.getByText('Inactive').className).toContain('text-light-on-surface-variant');
    });

    test('shows its skeleton while the schedules load', () => {
        rendered = renderView('server.schedules', { themes, model: listModel({ loading: true, schedules: [] }) });
        expect(screen.getByRole('status', { name: 'Loading schedules' })).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'New schedule' })).toBeNull();
    });

    test('an empty list offers the form', async () => {
        rendered = renderView('server.schedules', { themes, model: listModel({ schedules: [] }) });

        const create = screen.getAllByRole('button', { name: 'New schedule' });
        expect(create).toHaveLength(2);
        fireEvent.click(create[1]!);
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(button('Cancel', dialog));
        await dialogClosed();
    });

    test('an unreadable run time is shown as it came', () => {
        rendered = renderView('server.schedules', {
            themes,
            model: listModel({ schedules: [schedule({ lastRunAt: 'some day', onlyWhenOnline: false })] }),
        });
        expect(screen.getByText('some day').tagName).toBe('TIME');
        expect(screen.queryByText('Only when the server is online')).toBeNull();
    });
});

describe('the schedule form', () => {
    const cron = (dialog: HTMLElement, name: RegExp) => within(dialog).getByRole('textbox', { name });
    const scheduleName = (dialog: HTMLElement) => within(dialog).getByLabelText('Schedule name');

    async function openForm(create: ScheduleListModel['create'] = vi.fn(async () => true)): Promise<HTMLElement> {
        rendered = renderView('server.schedules', { themes, model: listModel({ create }) });
        const dialog = await openDialog('New schedule');
        fireEvent.change(scheduleName(dialog), { target: { value: ' Weekly wipe ' } });

        return dialog;
    }

    test('sends every cron field trimmed, and the online switch', async () => {
        const create = vi.fn(async () => true);
        const dialog = await openForm(create);

        fireEvent.change(cron(dialog, /^Minute/), { target: { value: ' 15 ' } });
        fireEvent.change(cron(dialog, /^Hour/), { target: { value: '6' } });
        fireEvent.change(cron(dialog, /^Day \(month\)/), { target: { value: '1' } });
        fireEvent.change(cron(dialog, /^Month/), { target: { value: '*/2' } });
        fireEvent.change(cron(dialog, /^Day \(week\)/), { target: { value: '1-5' } });
        fireEvent.click(within(dialog).getByRole('switch', { name: 'Only when the server is online' }));
        await click(button('Create schedule', dialog));

        expect(create).toHaveBeenCalledWith({
            name: 'Weekly wipe',
            minute: '15',
            hour: '6',
            dayOfMonth: '1',
            month: '*/2',
            dayOfWeek: '1-5',
            enabled: true,
            onlyWhenOnline: false,
        });
        await dialogClosed();
    });

    test('refuses an empty cron field', async () => {
        const create = vi.fn(async () => true);
        const dialog = await openForm(create);

        fireEvent.change(cron(dialog, /^Month/), { target: { value: '  ' } });
        await click(button('Create schedule', dialog));
        expect(within(dialog).getByRole('alert').textContent).toBe('Every cron field needs a value.');
        expect(create).not.toHaveBeenCalled();
    });

    test('typing a name clears the error', async () => {
        const dialog = await openForm();
        fireEvent.change(scheduleName(dialog), { target: { value: ' ' } });
        await click(button('Create schedule', dialog));
        expect(within(dialog).getByRole('alert').textContent).toBe('A schedule name is required.');

        fireEvent.change(scheduleName(dialog), { target: { value: 'Weekly' } });
        expect(within(dialog).queryByRole('alert')).toBeNull();
    });

    test('unfolds the cron guide inside the form', async () => {
        const dialog = await openForm();

        const toggle = button('Show cron guide', dialog);
        expect(within(dialog).queryByText('Every 5 units')).toBeNull();
        fireEvent.click(toggle);
        expect(within(dialog).getByText('Every 5 units')).not.toBeNull();
        expect(toggle.textContent).toBe('Hide cron guide');
        expect(document.getElementById(toggle.getAttribute('aria-controls')!)).not.toBeNull();
        fireEvent.click(toggle);
        expect(within(dialog).queryByText('Every 5 units')).toBeNull();
    });

    test.each([
        ['refused', () => vi.fn(async () => false)],
        ['failed', failing],
    ])('a %s request keeps the form for another try', async (_case, createRequest) => {
        const create = createRequest();
        const dialog = await openForm(create);

        await click(button('Create schedule', dialog));
        await click(button('Create schedule', dialog));
        expect(create).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('dialog')).not.toBeNull();
    });

    test('is locked while it saves and sent once', async () => {
        const request = deferred<boolean>();
        const create = vi.fn(() => request.promise);
        const dialog = await openForm(create);

        await click(button('Create schedule', dialog));
        expect(button('Saving', dialog)).toHaveProperty('disabled', true);
        expect(button('Cancel', dialog)).toHaveProperty('disabled', true);
        expect(scheduleName(dialog)).toHaveProperty('disabled', true);
        fireEvent.submit(dialog.querySelector('form')!);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(create).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('dialog')).not.toBeNull();

        await act(async () => request.resolve(true));
        await dialogClosed();
    });
});

describe('the schedule header', () => {
    function showSchedule(
        actions: Partial<ScheduleModel['actions']> = {},
        overrides: Partial<ScheduleModel> = {}
    ): void {
        const model = detailModel(overrides);
        rendered = renderView('server.schedule', {
            themes,
            model: { ...model, actions: { ...model.actions, ...actions } },
        });
    }

    test('links back to the schedules of the current server', () => {
        host.server = { attributes: { name: 'Survival', identifier: 'a1b2c3d4' } };
        showSchedule();
        expect(screen.getByRole('link', { name: 'Back to schedules' }).getAttribute('href')).toBe(
            '/server/a1b2c3d4/schedules'
        );
    });

    test('has no way back outside a server', () => {
        showSchedule();
        expect(screen.queryByRole('link', { name: 'Back to schedules' })).toBeNull();
    });

    test('counts one task in the singular', () => {
        showSchedule({}, { taskCount: 1 });
        expect(screen.getByText('1 task')).not.toBeNull();
    });

    test('a schedule without tasks cannot be run', () => {
        showSchedule({}, { taskCount: 0, schedule: schedule({ onlyWhenOnline: false }) });
        expect(screen.getByText('0 tasks')).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Run now' })).toBeNull();
        expect(screen.queryByText('Only when the server is online')).toBeNull();
    });

    test('a schedule that is processing can be neither run nor switched', () => {
        showSchedule({}, { schedule: schedule({ processing: true }) });
        expect(button('Run now')).toHaveProperty('disabled', true);
        expect(screen.getByRole('switch', { name: 'Schedule enabled' })).toHaveProperty('disabled', true);
    });

    test('says that a run was requested', () => {
        showSchedule({}, { running: true });
        expect(button('Running')).toHaveProperty('disabled', true);
        expect(button('Running').getAttribute('aria-busy')).toBe('true');
    });

    test('a failed run or switch can be tried again', async () => {
        const run = failing();
        const update = failing();
        showSchedule({ run, update });

        await click(button('Run now'));
        await click(button('Run now'));
        expect(run).toHaveBeenCalledTimes(2);

        const toggle = screen.getByRole('switch', { name: 'Schedule enabled' });
        await click(toggle);
        expect(toggle).toHaveProperty('disabled', false);
        expect(toggle).toHaveProperty('checked', true);
        await click(toggle);
        expect(update).toHaveBeenCalledTimes(2);
    });

    test('the switch waits for the running update', async () => {
        const request = deferred<boolean>();
        const update = vi.fn(() => request.promise);
        showSchedule({ update });

        const toggle = screen.getByRole('switch', { name: 'Schedule enabled' });
        await click(toggle);
        expect(toggle).toHaveProperty('disabled', true);
        await act(async () => request.resolve(true));
        expect(toggle).toHaveProperty('disabled', false);
        expect(update).toHaveBeenCalledTimes(1);
    });

    test('Cancel leaves the edit form without a request', async () => {
        const update = vi.fn(async () => true);
        showSchedule({ update });
        fireEvent.click(button('Cancel', await openDialog('Edit schedule')));
        await dialogClosed();
        expect(update).not.toHaveBeenCalled();
    });

    test.each([
        ['refused', () => vi.fn(async () => false)],
        ['failed', failing],
    ])('a %s deletion keeps the dialog, and Cancel leaves it', async (_case, createRemove) => {
        const remove = createRemove();
        showSchedule({ remove });

        const dialog = await openDialog('Delete schedule');
        await click(button('Delete schedule', dialog));
        await click(button('Delete schedule', dialog));
        expect(remove).toHaveBeenCalledTimes(2);

        fireEvent.click(button('Cancel', dialog));
        await dialogClosed();
        expect(remove).toHaveBeenCalledTimes(2);
    });

    test('a deletion cannot be cancelled while it runs', async () => {
        const request = deferred<boolean>();
        showSchedule({ remove: () => request.promise });

        const dialog = await openDialog('Delete schedule');
        await click(button('Delete schedule', dialog));
        expect(button('Deleting', dialog)).toHaveProperty('disabled', true);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeNull();
        await act(async () => request.resolve(true));
        await dialogClosed();
    });
});

describe('the task list', () => {
    function showTasks(
        actions: Partial<ScheduleTasksModel['actions']> = {},
        overrides: Partial<ScheduleTasksModel> = {}
    ): void {
        const model = tasksModel(overrides);
        rendered = renderView('server.schedule.tasks', {
            themes,
            model: { ...model, actions: { ...model.actions, ...actions } },
        });
    }

    test('an empty schedule offers the first task', async () => {
        showTasks({}, { tasks: [] });

        expect(screen.getByText('No tasks yet')).not.toBeNull();
        const add = screen.getAllByRole('button', { name: 'Add task' });
        expect(add).toHaveLength(2);
        fireEvent.click(add[1]!);
        fireEvent.click(button('Cancel', await screen.findByRole('dialog')));
        await dialogClosed();
    });

    test('an empty schedule offers nothing to a read-only viewer', () => {
        showTasks({}, { tasks: [], canUpdate: false });
        expect(screen.getByText('No tasks yet')).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull();
    });

    test('the first task never shows a delay, because it runs at once', () => {
        showTasks({}, { tasks: [{ ...taskList[0]!, timeOffset: 30 }] });
        expect(screen.queryByText('30 s later')).toBeNull();
    });

    test.each([
        ['refused', () => vi.fn(async () => false)],
        ['failed', failing],
    ])('a %s deletion keeps the dialog, and Cancel leaves it', async (_case, createRemove) => {
        const remove = createRemove();
        showTasks({ remove });

        const dialog = await openDialog('Delete task 3');
        await click(button('Delete task', dialog));
        await click(button('Delete task', dialog));
        expect(remove.mock.calls).toEqual([[3], [3]]);

        fireEvent.click(button('Cancel', dialog));
        await dialogClosed();
        expect(remove).toHaveBeenCalledTimes(2);
    });

    test('a deletion cannot be cancelled while it runs', async () => {
        const request = deferred<boolean>();
        showTasks({ remove: () => request.promise });

        const dialog = await openDialog('Delete task 1');
        await click(button('Delete task', dialog));
        expect(button('Deleting', dialog)).toHaveProperty('disabled', true);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeNull();
        await act(async () => request.resolve(true));
        await dialogClosed();
    });
});

describe('the task form', () => {
    const offset = (dialog: HTMLElement) => within(dialog).getByLabelText('Time offset (seconds)');
    const command = (dialog: HTMLElement) => within(dialog).getByLabelText('Command');

    async function openForm(
        create: ScheduleTasksModel['actions']['create'] = vi.fn(async () => true),
        overrides: Partial<ScheduleTasksModel> = {}
    ): Promise<HTMLElement> {
        const model = tasksModel(overrides);
        rendered = renderView('server.schedule.tasks', {
            themes,
            model: { ...model, actions: { ...model.actions, create } },
        });

        return openDialog('Add task');
    }

    test.each(['', '901', '-1'])('refuses the offset %j until it is corrected', async (value) => {
        const create = vi.fn(async () => true);
        const dialog = await openForm(create);

        fireEvent.change(command(dialog), { target: { value: 'save-all' } });
        fireEvent.change(offset(dialog), { target: { value } });
        await click(button('Create task', dialog));

        const message = within(dialog).getByText('Enter a time offset between 0 and 900 seconds.');
        expect(offset(dialog).getAttribute('aria-describedby')).toBe(message.id);
        expect(offset(dialog).getAttribute('aria-invalid')).toBe('true');
        expect(create).not.toHaveBeenCalled();

        fireEvent.change(offset(dialog), { target: { value: '900' } });
        expect(offset(dialog).getAttribute('aria-invalid')).toBeNull();
        await click(button('Create task', dialog));
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ timeOffset: 900 }));
    });

    test('refuses an empty command until it is typed', async () => {
        const create = vi.fn(async () => true);
        const dialog = await openForm(create);

        await click(button('Create task', dialog));
        const message = within(dialog).getByText('Enter a command for this task.');
        expect(command(dialog).getAttribute('aria-describedby')).toBe(message.id);
        expect(create).not.toHaveBeenCalled();

        fireEvent.change(command(dialog), { target: { value: 'save-all' } });
        expect(within(dialog).queryByText('Enter a command for this task.')).toBeNull();
        expect(command(dialog).getAttribute('aria-invalid')).toBeNull();
    });

    test('another action starts without the errors of the previous one', async () => {
        const dialog = await openForm(undefined, { form: taskForm(0) });

        await click(button('Create task', dialog));
        expect(within(dialog).getByText('Enter a command for this task.')).not.toBeNull();
        fireEvent.change(within(dialog).getByLabelText('Action'), { target: { value: 'backup' } });
        expect(within(dialog).queryByText('Enter a command for this task.')).toBeNull();

        await click(button('Create task', dialog));
        expect(within(dialog).getByRole('alert')).not.toBeNull();
        fireEvent.change(within(dialog).getByLabelText('Action'), { target: { value: 'power' } });
        expect(within(dialog).queryByRole('alert')).toBeNull();
    });

    test('an empty stored offset stays empty', async () => {
        const dialog = await openForm(undefined, {
            form: { ...TASK_FORM, values: () => ({ ...TASK_FORM.values(), timeOffset: null }) },
        });
        expect(offset(dialog)).toHaveProperty('value', '');
    });

    test('keeps a stored signal that the panel no longer lists', async () => {
        const update = vi.fn(async () => true);
        const model = tasksModel({ tasks: [{ ...taskList[2]!, payload: 'hibernate' }] });
        rendered = renderView('server.schedule.tasks', {
            themes,
            model: { ...model, actions: { ...model.actions, update } },
        });
        expect(screen.getByText('hibernate')).not.toBeNull();

        const dialog = await openDialog('Edit task 3');
        expect(within(dialog).getByLabelText('Power action')).toHaveProperty('value', 'hibernate');
        await click(button('Save task', dialog));
        expect(update).toHaveBeenCalledWith(3, expect.objectContaining({ payload: 'hibernate' }));
    });

    test.each([
        ['refused', () => vi.fn(async () => false)],
        ['failed', failing],
    ])('a %s request keeps the form for another try', async (_case, createRequest) => {
        const create = createRequest();
        const dialog = await openForm(create);

        fireEvent.change(command(dialog), { target: { value: 'save-all' } });
        await click(button('Create task', dialog));
        expect(command(dialog)).toHaveProperty('value', 'save-all');
        await click(button('Create task', dialog));
        expect(create).toHaveBeenCalledTimes(2);
    });

    test('is locked while it saves and sent once', async () => {
        const request = deferred<boolean>();
        const create = vi.fn(() => request.promise);
        const dialog = await openForm(create);

        fireEvent.change(command(dialog), { target: { value: 'save-all' } });
        await click(button('Create task', dialog));
        expect(button('Saving', dialog)).toHaveProperty('disabled', true);
        expect(button('Cancel', dialog)).toHaveProperty('disabled', true);
        expect(command(dialog)).toHaveProperty('disabled', true);
        fireEvent.submit(dialog.querySelector('form')!);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(create).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('dialog')).not.toBeNull();

        await act(async () => request.resolve(true));
        await dialogClosed();
    });
});

describe('task labels', () => {
    const t = (key: string) => translate('en', 'schedules', key);

    test.each([
        ['start', 'Start the server'],
        ['restart', 'Restart the server'],
        ['stop', 'Stop the server'],
        ['kill', 'Terminate the server'],
    ])('names the %s signal', (signal, label) => {
        expect(powerSignalLabel(signal, t, 'fallback')).toBe(label);
    });

    test('an unknown signal or action uses the label of the panel, else its own value', () => {
        const unknown = 'snapshot' as ScheduleTask['action'];
        expect(powerSignalLabel('hibernate', t, 'Hibernate')).toBe('Hibernate');
        expect(powerSignalLabel('hibernate', t)).toBe('hibernate');
        expect(taskActionLabel(unknown, t, 'Take a snapshot')).toBe('Take a snapshot');
        expect(taskActionLabel(unknown, t)).toBe('snapshot');
    });
});
