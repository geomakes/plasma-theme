import { afterEach, expect, test, vi } from 'vitest';
import { useState } from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { ConfirmDialog, confirmationMatches } from './ConfirmDialog';

let rendered: RenderedView | undefined;

afterEach(() => rendered?.unmount());

test('a confirmation must match exactly, case and spaces included', () => {
    expect(confirmationMatches('Survival', 'Survival')).toBe(true);
    expect(confirmationMatches('survival', 'Survival')).toBe(false);
    expect(confirmationMatches('Survival ', 'Survival')).toBe(false);
    expect(confirmationMatches('', 'DELETE')).toBe(false);
});

test('typed confirmation blocks the action until the exact text is typed', () => {
    const onConfirm = vi.fn();

    rendered = renderWithTheme(
        <ConfirmDialog
            open
            onClose={() => undefined}
            title='Reinstall Survival?'
            description='Every file the egg manages is replaced.'
            confirmLabel='Reinstall'
            requiredText='Survival'
            requiredTextLabel='server name'
            onConfirm={onConfirm}
        />
    );

    const input = screen.getByLabelText(/to confirm/);
    const confirm = screen.getByRole('button', { name: 'Reinstall' });

    expect(input).toHaveProperty('value', '');
    expect(confirm).toHaveProperty('disabled', true);

    act(() => fireEvent.change(input, { target: { value: 'survival' } }));
    expect(confirm).toHaveProperty('disabled', true);
    act(() => fireEvent.submit(input.closest('form') ?? input));
    expect(onConfirm).not.toHaveBeenCalled();

    act(() => fireEvent.change(input, { target: { value: 'Survival' } }));
    expect(confirm).toHaveProperty('disabled', false);
    act(() => fireEvent.click(confirm));
    expect(onConfirm).toHaveBeenCalledTimes(1);
});

test('a custom matcher can accept another answer for a typed confirmation', () => {
    const onConfirm = vi.fn();

    rendered = renderWithTheme(
        <ConfirmDialog
            open
            onClose={() => undefined}
            title='Delete s1_luckperms?'
            confirmLabel='Delete database'
            requiredText='s1_luckperms'
            matchesRequiredText={(typed, required) => typed === required || typed === 'luckperms'}
            onConfirm={onConfirm}
        />
    );

    const input = screen.getByLabelText(/to confirm/);
    const confirm = screen.getByRole('button', { name: 'Delete database' });

    act(() => fireEvent.change(input, { target: { value: 'luckperms' } }));
    expect(confirm).toHaveProperty('disabled', false);
    act(() => fireEvent.click(confirm));
    expect(onConfirm).toHaveBeenCalledTimes(1);
});

test('a plain confirmation confirms at once and disables both buttons while pending', () => {
    const onConfirm = vi.fn();

    rendered = renderWithTheme(
        <ConfirmDialog
            open
            onClose={() => undefined}
            title='Sign out?'
            confirmLabel='Sign out'
            tone='info'
            onConfirm={onConfirm}
        />
    );

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Sign out' })));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rendered = renderWithTheme(
        <ConfirmDialog
            open
            pending
            onClose={() => undefined}
            title='Sign out?'
            confirmLabel='Sign out'
            onConfirm={onConfirm}
        />
    );

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveProperty('disabled', true);
});

test('Cancel closes the dialog without confirming, and a reopened one starts empty', () => {
    const onConfirm = vi.fn();
    function Page() {
        const [open, setOpen] = useState(false);

        return (
            <>
                <button type='button' onClick={() => setOpen(true)}>
                    Delete world
                </button>
                <ConfirmDialog
                    open={open}
                    onClose={() => setOpen(false)}
                    title='Delete world?'
                    confirmLabel='Delete'
                    cancelLabel='Keep it'
                    requiredText='world'
                    requiredTextPrompt='Escribe world para confirmar'
                    copyButton={{ ariaLabel: 'Copiar world', copiedMessage: 'Copiado', failedMessage: 'Error' }}
                    onConfirm={onConfirm}
                />
            </>
        );
    }
    rendered = renderWithTheme(<Page />);
    const trigger = screen.getByText('Delete world');
    const field = () => screen.getByLabelText('Escribe world para confirmar');

    act(() => fireEvent.click(trigger));
    act(() => fireEvent.change(field(), { target: { value: 'world' } }));
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveProperty('disabled', false);
    expect(screen.getByRole('button', { name: 'Copiar world' })).not.toBeNull();
    act(() => fireEvent.click(screen.getByRole('button', { name: 'Keep it' })));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();

    act(() => fireEvent.click(trigger));
    expect(field()).toHaveProperty('value', '');
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveProperty('disabled', true);
});

test.each([
    [false, 1],
    [true, 0],
])('Escape with the action running (%s) asks to close %i times', (pending, closes) => {
    const onClose = vi.fn();
    rendered = renderWithTheme(
        <ConfirmDialog
            open
            pending={pending}
            onClose={onClose}
            title='Sign out?'
            confirmLabel='Sign out'
            onConfirm={() => undefined}
        />
    );

    act(() => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }));

    expect(onClose).toHaveBeenCalledTimes(closes);
});
