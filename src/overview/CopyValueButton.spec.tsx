import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { toast } from '@pterodactyl/sdk';
import { CopyValueButton } from './CopyValueButton';

const copyText = vi.hoisted(() => vi.fn<(text: string) => Promise<boolean>>());
vi.mock('../ui/clipboard', () => ({ copyText }));

const success = vi.spyOn(toast, 'success').mockReturnValue('id');
const failure = vi.spyOn(toast, 'error').mockReturnValue('id');

beforeEach(() => {
    vi.useFakeTimers();
    copyText.mockReset().mockResolvedValue(true);
    success.mockClear();
    failure.mockClear();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

const show = () =>
    render(
        <CopyValueButton
            value='203.0.113.10:25565'
            label='Copy server address'
            copiedMessage='Copied.'
            failedMessage='Could not copy.'
        />
    );
const button = () => screen.getByRole('button', { name: 'Copy server address' });
const icon = () => button().innerHTML;
const click = () => act(async () => void fireEvent.click(button()));
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

test('copies the value, not its label, and confirms for a moment', async () => {
    show();
    const idle = icon();

    await click();
    expect(copyText).toHaveBeenCalledWith('203.0.113.10:25565');
    expect(success).toHaveBeenCalledWith('Copied.');
    expect(failure).not.toHaveBeenCalled();
    expect(icon()).not.toBe(idle);

    pass(1499);
    expect(icon()).not.toBe(idle);
    pass(1);
    expect(icon()).toBe(idle);
});

test('a second copy keeps the confirmation for its own full moment', async () => {
    show();
    const idle = icon();
    await click();
    pass(1000);
    await click();

    pass(1000);
    expect(icon()).not.toBe(idle);
    pass(500);
    expect(icon()).toBe(idle);
});

test('a failed copy says so instead of confirming', async () => {
    copyText.mockResolvedValue(false);
    show();
    const idle = icon();

    await click();

    expect(failure).toHaveBeenCalledWith('Could not copy.');
    expect(success).not.toHaveBeenCalled();
    expect(icon()).toBe(idle);
});

test('leaving the page cancels the pending reset', async () => {
    const { unmount } = show();
    await click();
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
});
