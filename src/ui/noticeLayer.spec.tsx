import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NoticeDismissButton, NoticeLayer } from './noticeLayer';

afterEach(() => {
    cleanup();
    document.getElementById('plasma-notice-layer')?.remove();
});

test('notices of different views share one layer on the body, outside the page content', () => {
    const { container } = render(
        <>
            <NoticeLayer>
                <p>First notice</p>
            </NoticeLayer>
            <NoticeLayer>
                <p>Second notice</p>
            </NoticeLayer>
        </>
    );

    const layers = document.querySelectorAll('.plasma-notice-layer');
    expect(layers).toHaveLength(1);
    expect(layers[0]?.parentElement).toBe(document.body);
    expect(layers[0]?.textContent).toBe('First noticeSecond notice');
    expect(container.textContent).toBe('');
});

test('a notice leaves the layer with its view', () => {
    const { unmount } = render(
        <NoticeLayer>
            <p>Notice</p>
        </NoticeLayer>
    );
    expect(screen.getByText('Notice')).not.toBeNull();

    unmount();

    expect(screen.queryByText('Notice')).toBeNull();
});

test('the X is a named button that dismisses once per click', () => {
    const onDismiss = vi.fn();
    render(<NoticeDismissButton onDismiss={onDismiss} label='Dismiss alert' />);

    const button = screen.getByRole('button', { name: 'Dismiss alert' });
    expect(button.getAttribute('title')).toBe('Dismiss alert');
    fireEvent.click(button);
    expect(onDismiss).toHaveBeenCalledTimes(1);
});
