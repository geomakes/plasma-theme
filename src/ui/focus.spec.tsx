import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { useAutoFocus } from './focus';

afterEach(cleanup);

function Probe({ enabled = true }: { readonly enabled?: boolean }) {
    useAutoFocus('focus-probe', enabled);

    return (
        <div>
            <button type='button'>before</button>
            <input id='focus-probe' aria-label='Probe input' />
        </div>
    );
}

describe('useAutoFocus', () => {
    test('focuses the element with the id after mount', () => {
        render(<Probe />);

        expect(document.activeElement).toBe(screen.getByLabelText('Probe input'));
    });

    test('leaves focus alone when disabled', () => {
        render(<Probe enabled={false} />);

        expect(document.activeElement).not.toBe(screen.getByLabelText('Probe input'));
    });

    test('focuses when the condition turns true on a later render', () => {
        const { rerender } = render(<Probe enabled={false} />);
        const input = screen.getByLabelText('Probe input');
        expect(document.activeElement).not.toBe(input);

        rerender(<Probe enabled />);
        expect(document.activeElement).toBe(input);
    });
});
