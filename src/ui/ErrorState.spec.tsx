import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { ErrorState } from './ErrorState';

let rendered: RenderedView | undefined;

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
});

test('names the failure and offers no retry when there is nothing to retry', () => {
    rendered = renderWithTheme(<ErrorState message='The backups could not be loaded.' />);

    expect(screen.getByText('Something went wrong')).not.toBeNull();
    expect(screen.getByText('The backups could not be loaded.')).not.toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(rendered.container.querySelector('.plasma-empty')).toBeNull();
});

test('retries on request, and not again while a retry runs', () => {
    const onRetry = vi.fn();
    rendered = renderWithTheme(<ErrorState message='Failed.' onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    rendered.unmount();

    rendered = renderWithTheme(<ErrorState message='Failed.' onRetry={onRetry} retrying />);
    const busy = screen.getByRole('button') as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    fireEvent.click(busy);
    expect(onRetry).toHaveBeenCalledTimes(1);
});

test('the page layout replaces the view with a titled danger state and its retry', () => {
    const onRetry = vi.fn();
    rendered = renderWithTheme(
        <ErrorState layout='page' title='No schedules' message='Try later.' className='tall' onRetry={onRetry} />
    );

    const page = rendered.container.querySelector<HTMLElement>('.plasma-empty');
    expect(page?.dataset.plasmaTone).toBe('danger');
    expect(page?.classList.contains('tall')).toBe(true);
    expect(page?.textContent).toContain('No schedules');
    expect(page?.textContent).toContain('Try later.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
});

test('the inline alert takes the class of its card', () => {
    rendered = renderWithTheme(<ErrorState message='Failed.' className='mb-lg' />);

    expect(rendered.container.querySelector('.mb-lg')?.textContent).toContain('Failed.');
});
