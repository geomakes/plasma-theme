import { afterEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { MoveServerDialog, type MoveServerDialogProps } from './MoveServerDialog';
import type { ServerFolder } from './folderTree';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

let rendered: RenderedView | undefined;

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
});

function folder(id: number, name: string, children: readonly ServerFolder[] = []): ServerFolder {
    return {
        id,
        parent_id: null,
        name,
        slug: null,
        color: '#bd93f9',
        sort_order: 0,
        children,
        servers: [],
        server_count: 0,
    };
}

function openDialog(props: Partial<MoveServerDialogProps> = {}) {
    const onClose = vi.fn();
    const onConfirm = vi.fn<MoveServerDialogProps['onConfirm']>().mockResolvedValue(undefined);
    rendered = renderWithTheme(
        <MoveServerDialog
            open
            server={{ id: 1, name: 'Survival' }}
            folders={[folder(1, 'Minecraft', [folder(2, 'SMP')])]}
            currentFolderId={null}
            initialDestination={null}
            onClose={onClose}
            onConfirm={onConfirm}
            {...props}
        />
    );
    const dialog = screen.getByRole('dialog');

    return {
        dialog,
        onClose,
        onConfirm: props.onConfirm ?? onConfirm,
        option: (name: RegExp) => within(dialog).getByRole('button', { name }),
        button: (name: string) => within(dialog).getByRole<HTMLButtonElement>('button', { name }),
    };
}

describe('MoveServerDialog', () => {
    test('lists the folder tree, marks where the server is and starts there', () => {
        const { dialog, option } = openDialog({ currentFolderId: 2, initialDestination: 2 });

        expect(within(dialog).getByText('Move Survival')).not.toBeNull();
        expect(option(/^SMP/).getAttribute('aria-pressed')).toBe('true');
        expect(option(/^SMP/).textContent).toBe('SMPCurrent');
        expect(option(/^Minecraft/).textContent).toBe('Minecraft');
        expect(option(/^Ungrouped/).textContent).toBe('Ungrouped');
        // A subfolder is indented one step more than its parent.
        expect(option(/^Minecraft/).style.paddingLeft).toBe('0.75rem');
        expect(option(/^SMP/).style.paddingLeft).toBe('2rem');
    });

    test('confirms the chosen destination', async () => {
        const { option, button, onConfirm } = openDialog();
        expect(option(/^Ungrouped/).textContent).toBe('UngroupedCurrent');

        fireEvent.click(option(/^Minecraft/));
        expect(option(/^Minecraft/).getAttribute('aria-pressed')).toBe('true');
        expect(option(/^Ungrouped/).getAttribute('aria-pressed')).toBe('false');
        fireEvent.click(button('Move'));

        await waitFor(() => expect(onConfirm).toHaveBeenCalledExactlyOnceWith(1));
        await waitFor(() => expect(button('Cancel').disabled).toBe(false));
    });

    test('ignores close requests while the move is running', async () => {
        let finish: () => void = () => undefined;
        const { button, dialog, onClose } = openDialog({
            onConfirm: () => new Promise<void>((resolve) => (finish = resolve)),
        });
        fireEvent.click(button('Move'));
        await waitFor(() => expect(button('Cancel').disabled).toBe(true));
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(onClose).not.toHaveBeenCalled();

        finish();
        await waitFor(() => expect(button('Cancel').disabled).toBe(false));
        fireEvent.click(button('Cancel'));
        expect(onClose).toHaveBeenCalledOnce();
    });

    test('explains that there are no folders, and cannot move without a server', () => {
        const { dialog, button } = openDialog({ folders: [], server: null });

        expect(within(dialog).getByText('Move server')).not.toBeNull();
        expect(within(dialog).getByText('There are no folders yet. Create one with New folder first.')).not.toBeNull();
        expect(button('Move').disabled).toBe(true);
    });
});
