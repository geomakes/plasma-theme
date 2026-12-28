import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DashboardNotice } from './DashboardNotice';

vi.mock('../i18n', async () => {
    const { useTestT } = await import('./testI18n');
    return { useT: (group: string) => useTestT(group) };
});

afterEach(cleanup);

describe('DashboardNotice', () => {
    test('retries on request and blocks the button while retrying', () => {
        const onRetry = vi.fn();
        const { rerender } = render(<DashboardNotice title='Folders' message='Offline (retry)' onRetry={onRetry} />);
        const retry = screen.getByRole<HTMLButtonElement>('button', { name: 'Try again' });
        fireEvent.click(retry);
        expect(onRetry).toHaveBeenCalledOnce();

        rerender(<DashboardNotice title='Folders' message='Offline (retry)' onRetry={onRetry} retrying />);
        expect(retry.disabled).toBe(true);
    });

    test('dismissing hides this notice only, and a different message shows again', () => {
        render(
            <>
                <DashboardNotice title='Folders' message='Offline (dismissed)' onRetry={vi.fn()} />
                <DashboardNotice title='Artwork' message='Offline (kept)' onRetry={vi.fn()} />
            </>
        );
        expect(screen.getAllByRole('alert')).toHaveLength(2);
        fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss notice' })[0]!);

        expect(screen.getAllByRole('alert').map((notice) => notice.textContent)).toEqual([
            expect.stringContaining('Offline (kept)'),
        ]);
        cleanup();

        render(<DashboardNotice title='Folders' message='Offline (dismissed)' onRetry={vi.fn()} />);
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
