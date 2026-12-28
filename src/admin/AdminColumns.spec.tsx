import { afterEach, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import type { ExtensionSetupContext, ExtensionTableColumn, ExtensionTableRows } from '@pterodactyl/sdk';
import { registerAdminColumns } from './index';

const copyText = vi.hoisted(() => vi.fn(async (_text: string) => true));

vi.mock('../ui/clipboard', () => ({ copyText }));

const server = {
    object: 'admin.server',
    attributes: {
        id: 189,
        uuid: '0e9d0cf1-68a4-4ef8-a1c1-31f8f5a0c1b3',
        identifier: '61ggftzl',
        name: 'Survival SMP',
    },
} as unknown as ExtensionTableRows['admin.servers'];

let rendered: RenderedView | undefined;

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
    copyText.mockClear();
});

function registeredColumn(): ExtensionTableColumn<'admin.servers'> {
    const register = vi.fn();

    registerAdminColumns({ register } as unknown as ExtensionSetupContext['columns']);

    expect(register).toHaveBeenCalledTimes(1);
    const [name, column] = register.mock.calls[0] as [string, ExtensionTableColumn<'admin.servers'>];
    expect(name).toBe('admin.servers');

    return column;
}

test('registers one UUID column for the admin servers table', () => {
    const column = registeredColumn();

    expect(column.id).toBe('uuid');
    expect(column.label).toBe('UUID');
});

test('renders the full UUID selectable and copies it for the row', async () => {
    const UuidCell = registeredColumn().component;
    rendered = renderWithTheme(<UuidCell data={server} />);

    const value = screen.getByText(server.attributes.uuid);
    expect(value.tagName).toBe('CODE');
    expect(value.closest('.plasma-admin-uuid')).not.toBeNull();
    expect(value.textContent).toBe(server.attributes.uuid);
    expect(value.textContent).not.toBe(server.attributes.identifier);
    expect(value.className).toContain('select-all');
    expect(value.className).toContain('font-mono');

    const copy = screen.getByRole('button', { name: 'Copy UUID for Survival SMP' });
    await act(async () => {
        fireEvent.click(copy);
    });
    await waitFor(() => expect(copyText).toHaveBeenCalledWith(server.attributes.uuid));
});
