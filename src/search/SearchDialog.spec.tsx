import { useState } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { defineTheme, type AppSearchModel, type AppSearchResult, type FieldModel } from '@pterodactyl/sdk/theme';
import {
    createExtensionTestHost,
    renderView,
    renderWithTheme,
    type ExtensionTestHost,
    type RenderedView,
} from '@pterodactyl/sdk/testing';
import SearchDialog from './SearchDialog';
import { resetTestLocale, setTestLocale } from './testI18n';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: useTestT };
});

const themes = [defineTheme({ views: { 'app.search': SearchDialog } })];

const ARK: AppSearchResult = {
    identifier: 'ark12345',
    uuid: 'a94f1c2e-8b10-4f4e-9f11-000000000001',
    name: 'ARK Extinction',
    addresses: ['127.0.0.1:27017'],
    node: 'EU-West-1',
    destination: { to: '/server/$id', params: { id: 'ark12345' } },
};

const SURVIVAL: AppSearchResult = {
    identifier: 'smp67890',
    uuid: '4c82d910-3f22-4b5c-8d6e-000000000002',
    name: 'Survival SMP',
    addresses: ['51.75.12.4:25565'],
    node: 'US-East-1',
    destination: { to: '/server/$id', params: { id: 'smp67890' } },
};

function searchField(value = '', error: string | null = null): FieldModel {
    const setValue = vi.fn();

    return {
        fieldProps: {
            name: 'term',
            type: 'text',
            value,
            onChange: (event) => setValue(event.currentTarget.value),
            onBlur: vi.fn(),
        },
        setValue,
        error,
    };
}

function searchModel(overrides: Partial<AppSearchModel> = {}): AppSearchModel {
    return {
        open: false,
        show: vi.fn(),
        close: vi.fn(),
        shortcut: { aria: 'Control+/', label: 'Ctrl+/' },
        field: searchField(),
        results: [],
        loading: false,
        searched: false,
        error: null,
        ...overrides,
    };
}

function StubDefault() {
    return null;
}

let rendered: RenderedView | undefined;
const hosts: ExtensionTestHost[] = [];

beforeEach(() => {
    resetTestLocale();
    document.body.style.overflow = '';
});

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    for (const host of hosts.splice(0)) host.dispose();
    resetTestLocale();
    document.body.style.overflow = '';
    vi.clearAllMocks();
});

describe('app.search trigger', () => {
    test('draws the Stitch trigger, its shortcut and hands the click to model.show', () => {
        const show = vi.fn();
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ show }),
            className: 'plasma-search-trigger',
        });

        const trigger = screen.getByRole('button', { name: 'Search' });

        expect(trigger.className).toContain('plasma-search-trigger');
        expect(trigger.getAttribute('aria-keyshortcuts')).toBe('Control+/');
        expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.querySelector('svg')).not.toBeNull();
        expect(screen.queryByRole('dialog')).toBeNull();

        fireEvent.click(trigger);

        expect(show).toHaveBeenCalledTimes(1);
    });
});

describe('app.search dialog', () => {
    test('draws the Stitch modal: title, count, search field, results and footer hints', () => {
        rendered = renderView('app.search', {
            themes,
            model: searchModel({
                open: true,
                field: searchField('ark'),
                results: [ARK, SURVIVAL],
                searched: true,
            }),
        });

        const dialog = screen.getByRole('dialog');
        const heading = screen.getByRole('heading', { level: 2, name: 'Search servers' });

        expect(dialog.getAttribute('aria-modal')).toBe('true');
        expect(dialog.getAttribute('aria-labelledby')).toBe(heading.id);
        expect(screen.getByText('2 results')).not.toBeNull();

        const input = screen.getByRole('combobox', { name: 'Search term' });
        expect((input as HTMLInputElement).value).toBe('ark');
        expect(input.getAttribute('aria-expanded')).toBe('true');
        expect(input.getAttribute('aria-haspopup')).toBe('listbox');
        expect(input.getAttribute('aria-autocomplete')).toBe('list');
        expect(
            screen.getByText('Enter a server name, UUID, or IP:port allocation to filter your instances.')
        ).not.toBeNull();

        const list = screen.getByRole('listbox', { name: 'Search results' });
        const options = within(list).getAllByRole('option');

        expect(input.getAttribute('aria-controls')).toBe(list.id);
        expect(options).toHaveLength(2);
        expect(options[0]!.textContent).toContain('ARK Extinction');
        expect(options[0]!.textContent).toContain('127.0.0.1:27017');
        expect(options[0]!.textContent).toContain('a94f1c2e-8b10');
        expect(options[0]!.textContent).not.toContain(ARK.uuid);
        expect(options[0]!.textContent).toContain('EU-West-1');
        expect(options[0]!.getAttribute('href')).toBe('/server/ark12345');
        expect(options[0]!.getAttribute('aria-selected')).toBe('false');
        expect(options[1]!.textContent).toContain('Survival SMP');
        expect(screen.getByRole('button', { name: 'Clear search' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Close search modal' })).not.toBeNull();

        expect(screen.getByText('↑↓')).not.toBeNull();
        expect(screen.getByText('Navigate')).not.toBeNull();
        expect(screen.getByText('↵')).not.toBeNull();
        expect(screen.getByText('Open console')).not.toBeNull();
        expect(screen.getByText('ESC')).not.toBeNull();
        expect(screen.getByText('Close')).not.toBeNull();
    });

    test('uses the singular count for one result', () => {
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, results: [ARK], searched: true }),
        });

        expect(screen.getByText('1 result')).not.toBeNull();
        expect(screen.queryByText('1 results')).toBeNull();
    });

    test('shows nothing under the input before a term is searched', () => {
        rendered = renderView('app.search', { themes, model: searchModel({ open: true }) });

        const input = screen.getByRole('combobox', { name: 'Search term' });

        expect(input.getAttribute('aria-expanded')).toBe('false');
        expect(input.hasAttribute('aria-controls')).toBe(false);
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
        expect(screen.queryByText('No matching servers')).toBeNull();
        expect(screen.queryByText('0 results')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    });

    test('shows a subtle spinner while loading and hides the count', () => {
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, field: searchField('ark'), loading: true }),
        });

        const status = screen.getByRole('status');

        expect(status.textContent).toContain('Searching servers…');
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.queryByText('0 results')).toBeNull();
    });

    test('shows the Stitch empty state after a search with no results', () => {
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, field: searchField('zzz'), searched: true }),
        });

        expect(screen.getByText('0 results')).not.toBeNull();
        expect(screen.getByText('No matching servers')).not.toBeNull();
        expect(screen.getByText('Try another server name, UUID prefix, or port number.')).not.toBeNull();
        expect(screen.queryByRole('listbox')).toBeNull();
    });

    test('shows model.error in an alert instead of the empty state', () => {
        rendered = renderView('app.search', {
            themes,
            model: searchModel({
                open: true,
                field: searchField('ark'),
                error: 'Request failed with status code 500.',
            }),
        });

        const alert = screen.getByRole('alert');

        expect(alert.textContent).toContain('Request failed with status code 500.');
        expect(screen.queryByText('No matching servers')).toBeNull();
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.queryByText('0 results')).toBeNull();
    });

    test('shows field.error in place of the help text', () => {
        const message = 'Please enter at least three characters to begin searching.';
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, field: searchField('ar', message) }),
        });

        const input = screen.getByRole('combobox', { name: 'Search term' });
        const error = screen.getByText(message);

        expect(error.id).toBe(input.getAttribute('aria-describedby'));
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(
            screen.queryByText('Enter a server name, UUID, or IP:port allocation to filter your instances.')
        ).toBeNull();
    });

    test('renders the Spanish copy', () => {
        setTestLocale('es');
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, field: searchField('ark'), results: [ARK], searched: true }),
        });

        expect(screen.getByRole('heading', { level: 2, name: 'Buscar servidores' })).not.toBeNull();
        expect(screen.getByText('1 resultado')).not.toBeNull();
        expect(
            screen.getByText(
                'Introduce un nombre de servidor, UUID o asignación IP:puerto para filtrar tus instancias.'
            )
        ).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Limpiar búsqueda' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Buscar' })).not.toBeNull();
    });
});

describe('app.search field and keyboard', () => {
    test('wires the controlled input to field.fieldProps and field.setValue', () => {
        const field = searchField('');
        rendered = renderView('app.search', { themes, model: searchModel({ open: true, field }) });

        const input = screen.getByRole('combobox', { name: 'Search term' }) as HTMLInputElement;

        fireEvent.change(input, { target: { value: 'ark' } });

        expect(field.setValue).toHaveBeenCalledWith('ark');
    });

    test('clears through field.setValue and returns focus to the input', () => {
        const field = searchField('ark');
        rendered = renderView('app.search', { themes, model: searchModel({ open: true, field }) });

        const input = screen.getByRole('combobox', { name: 'Search term' });
        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

        expect(field.setValue).toHaveBeenCalledWith('');
        expect(document.activeElement).toBe(input);
    });

    test('moves aria-selected and aria-activedescendant with the arrow keys', () => {
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, field: searchField('ark'), results: [ARK, SURVIVAL], searched: true }),
        });

        const input = screen.getByRole('combobox', { name: 'Search term' });
        const options = (): HTMLElement[] =>
            within(screen.getByRole('listbox', { name: 'Search results' })).getAllByRole('option');

        expect(options().every((option) => option.getAttribute('aria-selected') === 'false')).toBe(true);
        expect(input.getAttribute('aria-activedescendant')).toBeNull();

        fireEvent.keyDown(input, { key: 'ArrowDown' });
        expect(options()[0]!.getAttribute('aria-selected')).toBe('true');
        expect(options()[1]!.getAttribute('aria-selected')).toBe('false');
        expect(input.getAttribute('aria-activedescendant')).toBe(options()[0]!.id);

        fireEvent.keyDown(input, { key: 'ArrowDown' });
        expect(options()[0]!.getAttribute('aria-selected')).toBe('false');
        expect(options()[1]!.getAttribute('aria-selected')).toBe('true');
        expect(input.getAttribute('aria-activedescendant')).toBe(options()[1]!.id);

        fireEvent.keyDown(input, { key: 'ArrowDown' });
        expect(options()[0]!.getAttribute('aria-selected')).toBe('true');

        fireEvent.keyDown(input, { key: 'ArrowUp' });
        expect(options()[1]!.getAttribute('aria-selected')).toBe('true');
    });

    test('activates the hovered result so the keyboard continues from it', () => {
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, field: searchField('ark'), results: [ARK, SURVIVAL], searched: true }),
        });

        const option = screen.getByRole('option', { name: /Survival SMP/ });
        fireEvent.mouseEnter(option);

        expect(option.getAttribute('aria-selected')).toBe('true');
        expect(option.getAttribute('data-active')).toBe('true');
    });

    test('opens the active result on Enter and closes the dialog', async () => {
        const host = createExtensionTestHost({ path: '/' });
        hosts.push(host);
        const close = vi.fn();
        rendered = renderWithTheme(
            <host.Wrapper>
                <SearchDialog
                    model={searchModel({
                        open: true,
                        close,
                        field: searchField('ark'),
                        results: [ARK, SURVIVAL],
                        searched: true,
                    })}
                    Default={StubDefault}
                />
            </host.Wrapper>
        );

        await screen.findByRole('dialog');
        const input = screen.getByRole('combobox', { name: 'Search term' });
        fireEvent.keyDown(input, { key: 'ArrowDown' });
        fireEvent.keyDown(input, { key: 'ArrowDown' });
        fireEvent.keyDown(input, { key: 'Enter' });

        expect(close).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(host.location().pathname).toBe('/server/smp67890'));
    });

    test('opens the first result on Enter when no option has been activated', async () => {
        const host = createExtensionTestHost({ path: '/' });
        hosts.push(host);
        const close = vi.fn();
        rendered = renderWithTheme(
            <host.Wrapper>
                <SearchDialog
                    model={searchModel({
                        open: true,
                        close,
                        field: searchField('ark'),
                        results: [ARK, SURVIVAL],
                        searched: true,
                    })}
                    Default={StubDefault}
                />
            </host.Wrapper>
        );

        await screen.findByRole('dialog');
        fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search term' }), { key: 'Enter' });

        expect(close).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(host.location().pathname).toBe('/server/ark12345'));
    });

    test('opens a clicked result and closes the dialog', async () => {
        const host = createExtensionTestHost({ path: '/' });
        hosts.push(host);
        const close = vi.fn();
        rendered = renderWithTheme(
            <host.Wrapper>
                <SearchDialog
                    model={searchModel({
                        open: true,
                        close,
                        field: searchField('ark'),
                        results: [ARK, SURVIVAL],
                        searched: true,
                    })}
                    Default={StubDefault}
                />
            </host.Wrapper>
        );

        await screen.findByRole('dialog');
        fireEvent.click(screen.getByRole('option', { name: /ARK Extinction/ }));

        expect(close).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(host.location().pathname).toBe('/server/ark12345'));
    });

    test('does not navigate on Enter while the results are loading or absent', () => {
        const close = vi.fn();
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, close, loading: true, field: searchField('ark') }),
        });

        fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search term' }), { key: 'Enter' });

        expect(close).not.toHaveBeenCalled();
    });
});

describe('app.search closing and focus', () => {
    test('closes on the close button and the overlay, but not on a click inside the dialog', () => {
        const close = vi.fn();
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, close, field: searchField('ark'), results: [ARK], searched: true }),
        });

        fireEvent.click(screen.getByRole('dialog'));
        expect(close).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Close search modal' }));
        expect(close).toHaveBeenCalledTimes(1);

        // A native button covers the backdrop (accessible replacement for a click handler on the overlay div).
        const backdrop = document.querySelector<HTMLElement>('[data-plasma-search-backdrop]');
        expect(backdrop).not.toBeNull();
        fireEvent.click(backdrop!);
        expect(close).toHaveBeenCalledTimes(2);
    });

    test('closes on Escape from the input', () => {
        const close = vi.fn();
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, close, field: searchField('ark'), results: [ARK], searched: true }),
        });

        fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search term' }), { key: 'Escape' });

        expect(close).toHaveBeenCalledTimes(1);
    });

    test('focuses the input, locks scroll, traps Tab and restores focus on close', async () => {
        function SearchHarness() {
            const [open, setOpen] = useState(false);
            const model: AppSearchModel = {
                open,
                show: () => setOpen(true),
                close: () => setOpen(false),
                shortcut: { aria: 'Control+/', label: 'Ctrl+/' },
                field: searchField(''),
                results: [],
                loading: false,
                searched: false,
                error: null,
            };

            return <SearchDialog model={model} Default={StubDefault} className='plasma-search-trigger' />;
        }

        rendered = renderWithTheme(<SearchHarness />);

        const trigger = screen.getByRole('button', { name: 'Search' });
        fireEvent.click(trigger);

        const input = screen.getByRole('combobox', { name: 'Search term' });

        expect(document.activeElement).toBe(input);
        expect(document.body.style.overflow).toBe('hidden');

        fireEvent.keyDown(input, { key: 'Tab' });
        const closeButton = screen.getByRole('button', { name: 'Close search modal' });
        expect(document.activeElement).toBe(closeButton);

        fireEvent.keyDown(closeButton, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(input);

        fireEvent.keyDown(input, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        expect(document.body.style.overflow).toBe('');
        expect(document.activeElement).toBe(trigger);
    });

    test('restores the body scroll lock when the dialog unmounts', () => {
        document.body.style.overflow = 'auto';
        rendered = renderView('app.search', { themes, model: searchModel({ open: true }) });

        expect(document.body.style.overflow).toBe('hidden');

        rendered.unmount();
        rendered = undefined;

        expect(document.body.style.overflow).toBe('auto');
    });

    test('ArrowUp starts from the last result and steps back one at a time', () => {
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, field: searchField('ark'), results: [ARK, SURVIVAL], searched: true }),
        });
        const input = screen.getByRole('combobox', { name: 'Search term' });
        const selected = () => screen.getByRole('option', { selected: true }).textContent;

        fireEvent.keyDown(input, { key: 'ArrowUp' });
        expect(selected()).toContain('Survival SMP');
        fireEvent.keyDown(input, { key: 'ArrowUp' });
        expect(selected()).toContain('ARK Extinction');
    });

    test('the arrows are left to the browser while there is no list, and other keys always are', () => {
        rendered = renderView('app.search', { themes, model: searchModel({ open: true }) });
        const input = screen.getByRole('combobox', { name: 'Search term' });

        // `fireEvent` answers true while the key was not taken over.
        expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(true);
        expect(fireEvent.keyDown(input, { key: 'a' })).toBe(true);
    });

    test('keys that only compose text neither move the selection, open a result nor close the dialog', () => {
        const close = vi.fn();
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, close, field: searchField('ark'), results: [ARK], searched: true }),
        });
        const input = screen.getByRole('combobox', { name: 'Search term' });

        for (const key of ['ArrowDown', 'Enter', 'Escape']) fireEvent.keyDown(input, { key, isComposing: true });

        expect(screen.queryByRole('option', { selected: true })).toBeNull();
        expect(close).not.toHaveBeenCalled();
    });

    test('Tab brings a focus that escaped the dialog back to its near end', () => {
        rendered = renderView('app.search', { themes, model: searchModel({ open: true }) });
        const input = screen.getByRole('combobox', { name: 'Search term' });
        const closeButton = screen.getByRole('button', { name: 'Close search modal' });
        const outside = screen.getByRole('button', { name: 'Search' });

        outside.focus();
        fireEvent.keyDown(outside, { key: 'Tab' });
        expect(document.activeElement).toBe(closeButton);
        outside.focus();
        fireEvent.keyDown(outside, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(input);
    });

    test('Tab moves normally between the controls inside the dialog', () => {
        rendered = renderView('app.search', {
            themes,
            model: searchModel({ open: true, field: searchField('ark') }),
        });
        const input = screen.getByRole('combobox', { name: 'Search term' });

        // With the clear button after it, the input is neither the first nor the last control.
        expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(true);
        expect(fireEvent.keyDown(input, { key: 'Tab', shiftKey: true })).toBe(true);
        expect(document.activeElement).toBe(input);
    });
});
