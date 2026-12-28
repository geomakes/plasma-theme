import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FolderMenu, type FolderMenuItem } from './FolderMenu';

afterEach(cleanup);

function openMenu(labels: readonly string[]) {
    const items = labels.map((label): FolderMenuItem & { onClick: ReturnType<typeof vi.fn<() => void>> } => ({
        key: label,
        icon: 'edit',
        label,
        onClick: vi.fn<() => void>(),
    }));
    render(<FolderMenu label='Folder actions' items={items} />);
    const trigger = screen.getByRole('button', { name: 'Folder actions' });
    fireEvent.click(trigger);

    return { trigger, menu: screen.getByRole('menu'), entries: screen.queryAllByRole('menuitem'), items };
}

describe('FolderMenu', () => {
    test('choosing an item closes the menu and runs only that action', () => {
        const { entries, items } = openMenu(['Rename', 'Delete']);
        fireEvent.click(entries[1]!);

        expect(screen.queryByRole('menu')).toBeNull();
        expect(items[1]?.onClick).toHaveBeenCalledOnce();
        expect(items[0]?.onClick).not.toHaveBeenCalled();
    });

    test('a press or another key inside the menu keeps it open with the focus in place', () => {
        const { menu, entries } = openMenu(['Rename', 'Delete']);
        fireEvent.mouseDown(entries[1]!);
        // `true`: the key was left to the browser.
        expect(fireEvent.keyDown(menu, { key: 'x' })).toBe(true);

        expect(screen.getByRole('menu')).toBe(menu);
        expect(document.activeElement).toBe(entries[0]);
    });

    test('ArrowUp steps to the previous item, and wraps from the first one', () => {
        const { menu, entries } = openMenu(['One', 'Two', 'Three']);
        fireEvent.keyDown(menu, { key: 'End' });
        fireEvent.keyDown(menu, { key: 'ArrowUp' });
        expect(document.activeElement).toBe(entries[1]);
        fireEvent.keyDown(menu, { key: 'ArrowUp' });
        fireEvent.keyDown(menu, { key: 'ArrowUp' });
        expect(document.activeElement).toBe(entries[2]);
    });

    test('the arrows enter the list from its near end when no item has the focus', () => {
        const { menu, entries } = openMenu(['One', 'Two', 'Three']);
        menu.focus();
        fireEvent.keyDown(menu, { key: 'ArrowDown' });
        expect(document.activeElement).toBe(entries[0]);
        menu.focus();
        fireEvent.keyDown(menu, { key: 'ArrowUp' });
        expect(document.activeElement).toBe(entries[2]);
    });

    test('the trigger opens only with the arrow keys, not with any key', () => {
        render(<FolderMenu label='Folder actions' items={[]} />);
        const trigger = screen.getByRole('button', { name: 'Folder actions' });
        fireEvent.keyDown(trigger, { key: 'x' });
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        fireEvent.keyDown(trigger, { key: 'ArrowDown' });
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
    });

    test('an empty menu swallows no arrow key', () => {
        const { menu } = openMenu([]);

        expect(fireEvent.keyDown(menu, { key: 'ArrowDown' })).toBe(true);
    });
});
