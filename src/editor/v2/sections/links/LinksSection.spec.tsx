import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from '@pterodactyl/sdk';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DEFAULT_THEME_FORM, PROVIDER_DEFAULTS } from '../../../editorModel';
import type { SectionProps } from '../../types';
import LinksSection from '../LinksSection';
import {
    createLink,
    deleteLink,
    fetchLinks,
    reorderLinks,
    resetLinks,
    updateLink,
    type AdminLink,
} from '../../../editorApi';

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('../../../editorApi', () => ({
    fetchLinks: vi.fn(),
    createLink: vi.fn(),
    updateLink: vi.fn(),
    deleteLink: vi.fn(),
    reorderLinks: vi.fn(),
    resetLinks: vi.fn(),
}));

const base = {
    url: '',
    icon: null,
    new_tab: false,
    enabled: true,
    permission: null,
    badge_text: null,
    badge_background: null,
    badge_color: null,
    badge_icon: null,
    children: [] as readonly AdminLink[],
};

function makeLinks(): readonly AdminLink[] {
    const fileManager: AdminLink = {
        ...base,
        id: 11,
        type: 'link',
        scope: 'server',
        label: 'File Manager',
        url: '/server/$id/files',
        icon: 'folder-open',
        order: 1,
    };
    const databases: AdminLink = {
        ...base,
        id: 12,
        type: 'link',
        scope: 'server',
        label: 'Databases',
        url: '/server/$id/databases',
        icon: 'database',
        new_tab: true,
        enabled: false,
        permission: 'database.*',
        order: 2,
    };
    const management: AdminLink = {
        ...base,
        id: 1,
        type: 'dropdown',
        scope: 'server',
        label: 'Management',
        order: 1,
        children: [fileManager, databases],
    };
    const consoleLink: AdminLink = {
        ...base,
        id: 2,
        type: 'link',
        scope: 'server',
        label: 'Console',
        url: '/server/$id/console',
        icon: 'terminal',
        order: 2,
    };
    const billing: AdminLink = {
        ...base,
        id: 3,
        type: 'link',
        scope: 'dashboard',
        label: 'Billing Area',
        url: '/panel/billing',
        order: 1,
    };

    return [management, consoleLink, billing];
}

function props(overrides: Partial<SectionProps> = {}): SectionProps {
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
        search: '',
        tab: '',
        onTab: vi.fn(),
        onPreview: vi.fn(),
        ...overrides,
    };
}

function renderSection(overrides: Partial<SectionProps> = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    return render(
        <QueryClientProvider client={client}>
            <LinksSection {...props(overrides)} />
        </QueryClientProvider>
    );
}

beforeEach(() => {
    vi.mocked(fetchLinks).mockResolvedValue(makeLinks());
    vi.mocked(updateLink).mockImplementation(async (id, fields) => ({ ...makeLinks()[0]!, id, ...fields }));
    vi.mocked(createLink).mockImplementation(async (input) => ({ ...makeLinks()[0]!, id: 99, ...input }));
    vi.mocked(deleteLink).mockResolvedValue(undefined);
    vi.mocked(reorderLinks).mockResolvedValue(undefined);
    vi.mocked(resetLinks).mockResolvedValue(makeLinks());
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('Navigation & Links section', () => {
    test('renders the Stitch categories, child rows, count badge and toolbar for the server scope', async () => {
        renderSection();

        expect(await screen.findByText('Management')).not.toBeNull();
        expect(screen.getByText('File Manager')).not.toBeNull();
        expect(screen.getByText('Databases')).not.toBeNull();
        expect(screen.getByText('Console')).not.toBeNull();
        expect(screen.getByTitle('2 links')).not.toBeNull();
        expect(screen.getByTitle('2 top-level items in this scope')).not.toBeNull();
        expect(screen.getByText('Drag items to reorder')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Add link' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Add category' })).not.toBeNull();
        expect(screen.getByRole('tab', { name: 'Server Links' }).getAttribute('aria-selected')).toBe('true');
        expect(screen.getByRole('tab', { name: 'Everywhere' })).not.toBeNull();
        expect(screen.getByRole('switch', { name: 'Toggle Databases' }).getAttribute('aria-checked')).toBe('false');
        expect(screen.getByRole('button', { name: 'Reset to defaults' })).not.toBeNull();
    });

    test('filters by the search prop, including children, and reports no matches', async () => {
        const view = renderSection({ search: 'database' });

        expect(await screen.findByText('Management')).not.toBeNull();
        expect(screen.queryByText('Console')).toBeNull();
        expect(screen.getByText('Databases')).not.toBeNull();

        view.rerender(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <LinksSection {...props({ search: 'nothing-here' })} />
            </QueryClientProvider>
        );
        expect(await screen.findByText('No links match “nothing-here”.')).not.toBeNull();
    });

    test('collapses and expands a category while keeping its header', async () => {
        renderSection();
        await screen.findByText('File Manager');

        fireEvent.click(screen.getByRole('button', { name: 'Collapse Management' }));
        expect(screen.queryByText('File Manager')).toBeNull();
        expect(screen.getByText('Management')).not.toBeNull();
        expect(screen.getByTitle('2 links')).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Expand Management' }));
        expect(screen.getByText('File Manager')).not.toBeNull();
    });

    test('toggles visibility and keeps every other field of the link', async () => {
        renderSection();
        await screen.findByText('File Manager');

        fireEvent.click(screen.getByRole('switch', { name: 'Toggle File Manager' }));

        await waitFor(() => expect(updateLink).toHaveBeenCalledTimes(1));
        expect(updateLink).toHaveBeenCalledWith(11, {
            type: 'link',
            label: 'File Manager',
            url: '/server/$id/files',
            icon: 'folder-open',
            new_tab: false,
            enabled: false,
            permission: null,
        });
        await waitFor(() => expect(fetchLinks).toHaveBeenCalledTimes(2));
        expect(toast.success).toHaveBeenCalledWith('Link disabled.');
    });

    test('reports a failed toggle as a toast and leaves the row in place', async () => {
        vi.mocked(updateLink).mockRejectedValueOnce(new Error('Server unavailable'));
        renderSection();
        await screen.findByText('File Manager');

        fireEvent.click(screen.getByRole('switch', { name: 'Toggle File Manager' }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
        expect(String(vi.mocked(toast.error).mock.calls[0]?.[0] ?? '')).not.toBe('');
        expect(screen.getByText('File Manager')).not.toBeNull();
    });

    test('reorders by keyboard buttons and by dragging a row onto another', async () => {
        const view = renderSection();
        await screen.findByText('File Manager');

        fireEvent.click(screen.getByRole('button', { name: 'Move Management down' }));
        await waitFor(() => expect(reorderLinks).toHaveBeenCalledWith([2, 1], null));

        fireEvent.click(screen.getByRole('button', { name: 'Move File Manager down' }));
        await waitFor(() => expect(reorderLinks).toHaveBeenCalledWith([12, 11], 1));

        vi.mocked(reorderLinks).mockClear();
        const handles = view.container.querySelectorAll<HTMLElement>('[draggable="true"]');
        if (handles.length < 4) throw new Error('Expected a drag handle per top-level card and child row');
        const dataTransfer = { effectAllowed: '', dropEffect: '', setData: vi.fn(), getData: vi.fn() };
        const fileHandle = handles[1];
        const fileRow = fileHandle?.closest('li');
        const targetRow = screen.getByText('Databases').closest('li');
        if (fileRow === undefined || fileRow === null || targetRow === null) throw new Error('Missing row for drag');
        fireEvent.dragStart(fileHandle!, { dataTransfer });
        fireEvent.dragOver(targetRow, { dataTransfer });
        fireEvent.drop(targetRow, { dataTransfer });
        await waitFor(() => expect(reorderLinks).toHaveBeenCalledWith([12, 11], 1));

        vi.mocked(reorderLinks).mockClear();
        const categoryHandle = handles[0];
        const secondTopLevel = screen.getByText('Console').closest('li');
        if (categoryHandle === undefined || secondTopLevel === null) throw new Error('Missing top-level drag target');
        fireEvent.dragStart(categoryHandle, { dataTransfer });
        fireEvent.dragOver(secondTopLevel, { dataTransfer });
        fireEvent.drop(secondTopLevel, { dataTransfer });
        await waitFor(() => expect(reorderLinks).toHaveBeenCalledWith([2, 1], null));
    });

    test('creates, edits and deletes links through the dialogs', async () => {
        renderSection();
        await screen.findByText('File Manager');

        fireEvent.click(screen.getByRole('button', { name: 'Add category' }));
        const createDialog = await screen.findByRole('dialog');
        expect(within(createDialog).getByText('Add category')).not.toBeNull();
        fireEvent.change(within(createDialog).getByLabelText('Label'), { target: { value: 'Support' } });
        fireEvent.click(within(createDialog).getByRole('button', { name: 'Create category' }));
        await waitFor(() => expect(createLink).toHaveBeenCalledTimes(1));
        expect(createLink).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'dropdown', label: 'Support', scope: 'server', parent_id: null, url: '' })
        );
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(toast.success).toHaveBeenCalledWith('Category created.');

        fireEvent.click(screen.getByRole('button', { name: 'Edit File Manager' }));
        const editDialog = await screen.findByRole('dialog');
        const labelInput = within(editDialog).getByLabelText('Label');
        expect((labelInput as HTMLInputElement).value).toBe('File Manager');
        fireEvent.change(labelInput, { target: { value: 'Files' } });
        fireEvent.click(within(editDialog).getByRole('button', { name: 'Save changes' }));
        await waitFor(() => expect(updateLink).toHaveBeenCalledWith(11, expect.objectContaining({ label: 'Files' })));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(toast.success).toHaveBeenCalledWith('Link updated.');

        fireEvent.click(screen.getByRole('button', { name: 'Delete Databases' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Delete Databases?')).not.toBeNull();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete link' }));
        await waitFor(() => expect(deleteLink).toHaveBeenCalledWith(12));
        expect(toast.success).toHaveBeenCalledWith('Link deleted.');
    });

    test('adds a child link to a category with a chosen icon and validates its URL', async () => {
        renderSection();
        await screen.findByText('File Manager');

        fireEvent.click(screen.getByRole('button', { name: 'Add link to Management' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.change(within(dialog).getByLabelText('Label'), { target: { value: 'Schedules' } });
        fireEvent.change(within(dialog).getByLabelText('URL or path'), { target: { value: 'ftp://nope' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Create link' }));
        expect(await within(dialog).findByRole('alert')).not.toBeNull();
        expect(within(dialog).getByText('Use a path such as /server/$id/files or an https:// URL.')).not.toBeNull();
        expect(createLink).not.toHaveBeenCalled();

        fireEvent.change(within(dialog).getByLabelText('URL or path'), { target: { value: '/server/$id/schedules' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'No icon' }));
        const search = await within(dialog).findByRole('searchbox', { name: 'Search icons' });
        fireEvent.change(search, { target: { value: 'terminal' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'terminal' }));
        expect(within(dialog).queryByRole('searchbox', { name: 'Search icons' })).toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Create link' }));
        await waitFor(() => expect(createLink).toHaveBeenCalledTimes(1));
        expect(createLink).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'link',
                label: 'Schedules',
                url: '/server/$id/schedules',
                icon: 'terminal',
                parent_id: 1,
            })
        );
        expect(toast.success).toHaveBeenCalledWith('Link created.');
    });

    test('validates the add-link dialog and resets the current scope from the footer', async () => {
        renderSection();
        await screen.findByText('File Manager');

        fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
        const addDialog = await screen.findByRole('dialog');
        fireEvent.click(within(addDialog).getByRole('button', { name: 'Create link' }));
        expect(await within(addDialog).findByRole('alert')).not.toBeNull();
        expect(within(addDialog).getByText('Enter a label for the link.')).not.toBeNull();
        expect(createLink).not.toHaveBeenCalled();
        fireEvent.click(within(addDialog).getByRole('button', { name: 'Cancel' }));

        fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Reset Server links to defaults?')).not.toBeNull();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Reset to defaults' }));
        await waitFor(() => expect(resetLinks).toHaveBeenCalledWith('server'));
        expect(toast.success).toHaveBeenCalledWith('Restored the default server links.');
    });

    test('switches scope and hides the reset footer for Everywhere', async () => {
        renderSection();
        await screen.findByText('Management');

        fireEvent.click(screen.getByRole('tab', { name: 'Dashboard' }));
        expect(await screen.findByText('Billing Area')).not.toBeNull();
        expect(screen.queryByText('Management')).toBeNull();

        fireEvent.click(screen.getByRole('tab', { name: 'Everywhere' }));
        expect(await screen.findByText('No everywhere links yet')).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Reset to defaults' })).toBeNull();
    });

    test('moves the matches of a search among themselves, leaving the hidden links in place', async () => {
        const link = (id: number, label: string): AdminLink => ({
            ...base,
            id,
            type: 'link',
            scope: 'server',
            label,
            url: `/${label}`,
            order: id,
        });
        vi.mocked(fetchLinks).mockResolvedValue([
            link(1, 'Home'),
            link(2, 'Shop'),
            link(3, 'Doc one'),
            link(4, 'Forum'),
            link(5, 'Doc two'),
        ]);
        renderSection({ search: 'doc' });

        fireEvent.click(await screen.findByRole('button', { name: 'Move Doc two up' }));

        await waitFor(() => expect(reorderLinks).toHaveBeenCalledWith([1, 2, 5, 4, 3], null));
    });

    test('drops a link upwards into the slot of the one it lands on', async () => {
        renderSection();
        const target = (await screen.findByText('Management')).closest('li');
        const source = screen.getByText('Console').closest('li');
        const handle = source?.querySelector('[draggable="true"]');
        if (!handle || target === null) throw new Error('Missing drag rows');
        const dataTransfer = { effectAllowed: '', dropEffect: '', setData: vi.fn() };

        fireEvent.dragStart(handle, { dataTransfer });
        expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', 'top:2');
        // Accepting the drop is what preventDefault means here.
        expect(fireEvent.dragOver(target, { dataTransfer })).toBe(false);
        expect(dataTransfer.dropEffect).toBe('move');
        fireEvent.drop(target, { dataTransfer });

        await waitFor(() => expect(reorderLinks).toHaveBeenCalledWith([2, 1], null));
    });

    test('refuses drops on itself, on another level and after the drag has ended', async () => {
        renderSection();
        const childRow = (await screen.findByText('File Manager')).closest('li');
        const topRow = screen.getByText('Console').closest('li');
        const sibling = screen.getByText('Databases').closest('li');
        const handle = childRow?.querySelector('[draggable="true"]');
        if (!handle || childRow === null || topRow === null || sibling === null) throw new Error('Missing drag rows');
        const dataTransfer = { effectAllowed: '', dropEffect: '', setData: vi.fn() };

        fireEvent.dragStart(handle, { dataTransfer });
        for (const row of [childRow, topRow]) {
            expect(fireEvent.dragOver(row, { dataTransfer })).toBe(true);
            expect(fireEvent.drop(row, { dataTransfer })).toBe(true);
        }
        fireEvent.dragEnd(handle, { dataTransfer });
        expect(fireEvent.dragOver(sibling, { dataTransfer })).toBe(true);
        expect(fireEvent.drop(sibling, { dataTransfer })).toBe(true);

        expect(reorderLinks).not.toHaveBeenCalled();
    });

    test('the arrows stop at both ends of a list', async () => {
        renderSection();
        await screen.findByText('File Manager');
        const disabled = (name: string) => (screen.getByRole('button', { name }) as HTMLButtonElement).disabled;

        expect(disabled('Move Management up')).toBe(true);
        expect(disabled('Move Management down')).toBe(false);
        expect(disabled('Move Console up')).toBe(false);
        expect(disabled('Move Console down')).toBe(true);
        expect(disabled('Move File Manager up')).toBe(true);
        expect(disabled('Move Databases down')).toBe(true);

        fireEvent.click(screen.getByRole('button', { name: 'Move Databases up' }));
        await waitFor(() => expect(reorderLinks).toHaveBeenCalledWith([12, 11], 1));
        await waitFor(() => expect(disabled('Move Console up')).toBe(false));
        fireEvent.click(screen.getByRole('button', { name: 'Move Console up' }));
        await waitFor(() => expect(reorderLinks).toHaveBeenLastCalledWith([2, 1], null));
    });

    test('a category is switched on, edited and deleted from its card', async () => {
        const [management, ...rest] = makeLinks();
        vi.mocked(fetchLinks).mockResolvedValue([{ ...management!, enabled: false }, ...rest]);
        renderSection();

        fireEvent.click(await screen.findByRole('switch', { name: 'Toggle Management' }));
        await waitFor(() =>
            expect(updateLink).toHaveBeenCalledWith(1, expect.objectContaining({ type: 'dropdown', enabled: true }))
        );
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Link enabled.'));

        fireEvent.click(screen.getByRole('button', { name: 'Edit Management' }));
        const editDialog = await screen.findByRole('dialog', { name: 'Edit category' });
        expect(within(editDialog).queryByLabelText('URL or path')).toBeNull();
        expect(within(editDialog).queryByLabelText('Permission')).toBeNull();
        fireEvent.change(within(editDialog).getByLabelText('Label'), { target: { value: ' Tools ' } });
        fireEvent.click(within(editDialog).getByRole('button', { name: 'Save changes' }));
        await waitFor(() =>
            expect(updateLink).toHaveBeenLastCalledWith(1, {
                type: 'dropdown',
                label: 'Tools',
                url: '',
                icon: null,
                new_tab: false,
                enabled: false,
                permission: null,
            })
        );
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Category updated.'));

        fireEvent.click(screen.getByRole('button', { name: 'Delete Management' }));
        const confirm = await screen.findByRole('dialog', { name: 'Delete the Management category?' });
        expect(within(confirm).getByText('Its links are deleted too. This cannot be undone.')).not.toBeNull();
        fireEvent.click(within(confirm).getByRole('button', { name: 'Delete category' }));
        await waitFor(() => expect(deleteLink).toHaveBeenCalledWith(1));
    });

    test('a top-level link is toggled, edited with every field and deleted from its card', async () => {
        renderSection();

        fireEvent.click(await screen.findByRole('switch', { name: 'Toggle Console' }));
        await waitFor(() => expect(updateLink).toHaveBeenCalledWith(2, expect.objectContaining({ enabled: false })));

        fireEvent.click(screen.getByRole('button', { name: 'Edit Console' }));
        const dialog = await screen.findByRole('dialog', { name: 'Edit link' });
        fireEvent.change(within(dialog).getByLabelText('URL or path'), { target: { value: ' https://a.example ' } });
        fireEvent.change(within(dialog).getByLabelText('Permission'), { target: { value: 'file.*' } });
        fireEvent.click(within(dialog).getByRole('switch', { name: 'Open in a new tab' }));
        fireEvent.click(within(dialog).getByRole('switch', { name: 'Enabled' }));
        fireEvent.click(within(dialog).getByRole('button', { name: 'terminal' }));
        fireEvent.click(within(dialog).getByRole('button', { name: 'No icon' }));
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
        await waitFor(() =>
            expect(updateLink).toHaveBeenLastCalledWith(2, {
                type: 'link',
                label: 'Console',
                url: 'https://a.example',
                icon: null,
                new_tab: true,
                enabled: false,
                permission: 'file.*',
            })
        );
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'Delete Console' }));
        const confirm = await screen.findByRole('dialog', { name: 'Delete Console?' });
        fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(deleteLink).not.toHaveBeenCalled();
    });

    test('says what each row needs and where it opens', async () => {
        renderSection();

        const databases = (await screen.findByText('Databases')).closest('li');
        if (databases === null) throw new Error('Missing row');
        expect(within(databases).getByText('Opens in a new tab')).not.toBeNull();
        expect(within(databases).getByText('Requires Databases permission')).not.toBeNull();
        expect(
            within(databases).getByTitle(
                'Databases — /server/$id/databases · requires Databases permission · opens in a new tab'
            )
        ).not.toBeNull();
        const files = screen.getByText('File Manager').closest('li');
        if (files === null) throw new Error('Missing row');
        expect(within(files).queryByText('Opens in a new tab')).toBeNull();
    });

    test('an empty category says so, and an unnamed place is titled by its label', async () => {
        const [management] = makeLinks();
        vi.mocked(fetchLinks).mockResolvedValue([
            { ...management!, children: [] },
            { ...base, id: 8, type: 'link', scope: 'server', label: 'Bare', order: 5 },
        ]);
        renderSection();

        expect(await screen.findByText('No links in this category yet.')).not.toBeNull();
        expect(screen.getByTitle('0 links')).not.toBeNull();
        expect(screen.getByTitle('Bare')).not.toBeNull();
    });

    test('counts one link in the singular', async () => {
        const [management] = makeLinks();
        vi.mocked(fetchLinks).mockResolvedValue([{ ...management!, children: management!.children.slice(0, 1) }]);
        renderSection();

        expect(await screen.findByTitle('1 link')).not.toBeNull();
        expect(screen.getByTitle('1 top-level item in this scope')).not.toBeNull();
    });

    test('shows loading, then a list error that a retry recovers from', async () => {
        vi.mocked(fetchLinks).mockRejectedValueOnce(new Error('Backend unavailable'));
        renderSection();

        expect(screen.getByRole('status', { name: 'Loading navigation links' })).not.toBeNull();
        expect(await screen.findByText('Backend unavailable')).not.toBeNull();
        expect(screen.queryByText(/top-level/)).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /retry|try again/i }));
        expect(await screen.findByText('Management')).not.toBeNull();
    });

    test('an empty scope offers to add a link or to restore its defaults', async () => {
        const onPreview = vi.fn();
        renderSection({ onPreview });
        await screen.findByText('Management');

        fireEvent.click(screen.getByRole('tab', { name: 'Account' }));
        expect(onPreview).toHaveBeenLastCalledWith({ page: 'account' });
        expect(await screen.findByText('No account links yet')).not.toBeNull();
        // The footer gives way to the action of the empty state.
        fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
        const reset = await screen.findByRole('dialog', { name: 'Reset Account links to defaults?' });
        fireEvent.click(within(reset).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(resetLinks).not.toHaveBeenCalled();

        const addButtons = screen.getAllByRole('button', { name: 'Add link' });
        fireEvent.click(addButtons.at(-1)!);
        const dialog = await screen.findByRole('dialog', { name: 'Add link' });
        fireEvent.change(within(dialog).getByLabelText('Label'), { target: { value: 'Help' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Create link' }));
        expect((await within(dialog).findByRole('alert')).textContent).toBe('Enter a URL or a path for the link.');
        fireEvent.change(within(dialog).getByLabelText('URL or path'), { target: { value: '/help' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Create link' }));
        await waitFor(() =>
            expect(createLink).toHaveBeenCalledWith({
                type: 'link',
                label: 'Help',
                url: '/help',
                icon: null,
                new_tab: false,
                enabled: true,
                permission: null,
                parent_id: null,
                scope: 'account',
            })
        );
    });

    test('a failed save stays in the dialog with its message', async () => {
        vi.mocked(updateLink).mockRejectedValueOnce(new Error('Label taken'));
        renderSection();
        fireEvent.click(await screen.findByRole('button', { name: 'Edit Console' }));
        const dialog = await screen.findByRole('dialog');

        fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

        expect((await within(dialog).findByRole('alert')).textContent).toBe('Label taken');
        expect(toast.error).toHaveBeenCalledWith('Label taken');
        expect((within(dialog).getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled).toBe(
            false
        );
        expect(fetchLinks).toHaveBeenCalledTimes(1);
    });

    test('a dialog cannot be closed while it saves', async () => {
        let finish: () => void = () => undefined;
        vi.mocked(updateLink).mockReturnValueOnce(
            new Promise((resolve) => {
                finish = () => resolve(makeLinks()[1]!);
            })
        );
        renderSection();
        fireEvent.click(await screen.findByRole('button', { name: 'Edit Console' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

        await waitFor(() =>
            expect((within(dialog).getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true)
        );
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeNull();

        finish();
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('failed moves, deletions and resets are reported and keep their dialog', async () => {
        vi.mocked(reorderLinks).mockRejectedValueOnce(new Error('No move'));
        vi.mocked(deleteLink).mockRejectedValueOnce(new Error('No delete'));
        vi.mocked(resetLinks).mockRejectedValueOnce(new Error('No reset'));
        renderSection();

        fireEvent.click(await screen.findByRole('button', { name: 'Move Console up' }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No move'));

        fireEvent.click(screen.getByRole('button', { name: 'Delete Console' }));
        const confirm = await screen.findByRole('dialog');
        fireEvent.click(within(confirm).getByRole('button', { name: 'Delete link' }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No delete'));
        expect(screen.getByRole('dialog', { name: 'Delete Console?' })).not.toBeNull();
        fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
        const reset = await screen.findByRole('dialog');
        fireEvent.click(within(reset).getByRole('button', { name: 'Reset to defaults' }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No reset'));
        expect(screen.getByRole('dialog', { name: 'Reset Server links to defaults?' })).not.toBeNull();
        expect(toast.success).not.toHaveBeenCalled();
    });
});
