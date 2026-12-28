import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Terminal } from 'lucide-react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { IconPickerField, type IconPickerFieldProps } from './IconPickerField';
import type { IconChoice } from './linkModel';

const CHOICES: readonly IconChoice[] = [
    { name: 'terminal', icon: Terminal },
    { name: 'database', icon: Terminal },
];

function mount(onChange = vi.fn(), overrides: Partial<IconPickerFieldProps> = {}) {
    render(
        <IconPickerField
            fieldKey='icon'
            label='Icon'
            value=''
            onChange={onChange}
            choices={CHOICES}
            fallbackIcon={Terminal}
            allowClear
            {...overrides}
        />
    );

    return onChange;
}

afterEach(() => cleanup());

describe('IconPickerField', () => {
    test('opens the panel, focuses the search input and closes it on Escape', () => {
        mount();

        expect(screen.queryByRole('searchbox', { name: 'Search icons' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'No icon' }));

        const search = screen.getByRole('searchbox', { name: 'Search icons' });
        // The search input receives focus when the inline panel opens (accessible replacement for autoFocus).
        expect(document.activeElement).toBe(search);

        // Keys other than Escape leave the panel open.
        fireEvent.keyDown(search, { key: 't' });
        expect(screen.queryByRole('searchbox', { name: 'Search icons' })).not.toBeNull();

        fireEvent.keyDown(search, { key: 'Escape' });
        expect(screen.queryByRole('searchbox', { name: 'Search icons' })).toBeNull();
    });

    test('Escape on the trigger closes an open panel and selecting a choice reports it', () => {
        const onChange = mount();

        const trigger = screen.getByRole('button', { name: 'No icon' });
        fireEvent.click(trigger);
        fireEvent.keyDown(trigger, { key: 'Escape' });
        expect(screen.queryByRole('searchbox', { name: 'Search icons' })).toBeNull();

        fireEvent.click(trigger);
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search icons' }), { target: { value: 'data' } });
        fireEvent.click(screen.getByRole('button', { name: 'database' }));
        expect(onChange).toHaveBeenCalledWith('database');
        expect(screen.queryByRole('searchbox', { name: 'Search icons' })).toBeNull();
    });

    test('a name outside the list can be used only where custom names are allowed', () => {
        const onChange = mount(vi.fn(), { allowCustom: true, value: 'terminal' });
        fireEvent.click(screen.getByRole('button', { name: 'terminal' }));
        const search = screen.getByRole('searchbox', { name: 'Search icons' });

        // Neither an invalid name nor one the list already offers.
        for (const value of ['bad name!', 'database']) {
            fireEvent.change(search, { target: { value } });
            expect(screen.queryByRole('button', { name: /^Use/ })).toBeNull();
        }
        fireEvent.change(search, { target: { value: ' Rocket-2 ' } });
        expect(screen.queryByText(/No icons match/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Use “rocket-2”' }));

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith('rocket-2');
        expect(screen.queryByRole('searchbox', { name: 'Search icons' })).toBeNull();
    });

    test('a search without matches says so and hides the "No icon" choice', () => {
        mount();
        fireEvent.click(screen.getByRole('button', { name: 'No icon' }));
        const choices = screen.getByRole('group', { name: 'Icon choices' });
        expect(choices.querySelectorAll('button')).toHaveLength(3);

        fireEvent.change(screen.getByRole('searchbox', { name: 'Search icons' }), { target: { value: 'rocket' } });

        expect(screen.getByText('No icons match “rocket”.')).not.toBeNull();
        expect(choices.querySelectorAll('button')).toHaveLength(0);
    });

    test('marks the current choice and clears it', () => {
        const onChange = mount(vi.fn(), { value: 'database', help: 'Pick one.' });
        const trigger = screen.getByRole('button', { name: 'database' });
        expect(document.getElementById(trigger.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Pick one.');
        fireEvent.click(trigger);

        const pressed = screen.getAllByRole('button', { pressed: true });
        expect(pressed.map((button) => button.textContent)).toEqual(['database']);
        fireEvent.click(screen.getByRole('button', { name: 'No icon' }));
        expect(onChange).toHaveBeenCalledWith('');
    });

    test('a required icon invites to choose one and cannot be cleared', () => {
        mount(vi.fn(), { allowClear: false });
        const trigger = screen.getByRole('button', { name: 'Choose an icon' });

        // Keys on a closed picker belong to the dialog around it.
        fireEvent.keyDown(trigger, { key: 'Escape' });
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(trigger);
        expect(screen.queryByRole('button', { name: 'No icon' })).toBeNull();
    });
});
