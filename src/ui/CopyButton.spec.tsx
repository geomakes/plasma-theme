import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { toast } from '@pterodactyl/sdk';
import { CopyButton } from './CopyButton';

const copyText = vi.hoisted(() => vi.fn<(text: string) => Promise<boolean>>());
vi.mock('./clipboard', () => ({ copyText }));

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

const click = () => act(async () => void fireEvent.click(screen.getByRole('button')));
const icon = () => screen.getByRole('button').querySelector('svg')?.getAttribute('class') ?? '';

test('copies the text, confirms it, and shows the copy icon again after a moment', async () => {
    render(<CopyButton text='10.0.0.1:25565' label='server address' />);
    expect(screen.getByRole('button', { name: 'Copy server address' })).not.toBeNull();
    const idle = icon();

    await click();
    expect(copyText).toHaveBeenCalledWith('10.0.0.1:25565');
    expect(success).toHaveBeenCalledWith('Copied server address.');
    expect(failure).not.toHaveBeenCalled();
    expect(icon()).not.toBe(idle);

    act(() => void vi.advanceTimersByTime(1499));
    expect(icon()).not.toBe(idle);
    act(() => void vi.advanceTimersByTime(1));
    expect(icon()).toBe(idle);
});

test('a failed copy says so and never shows the check mark', async () => {
    copyText.mockResolvedValue(false);
    render(<CopyButton text='secret' label='API key' />);
    const idle = icon();

    await click();

    expect(failure).toHaveBeenCalledWith('Could not copy the API key. Select it and copy it by hand.');
    expect(success).not.toHaveBeenCalled();
    expect(icon()).toBe(idle);
});

test('localized strings replace the English ones', async () => {
    const texts = { ariaLabel: 'Copiar dirección', copiedMessage: 'Copiado.', failedMessage: 'No se pudo copiar.' };
    render(<CopyButton text='x' label='address' {...texts} />);

    expect(screen.getByRole('button', { name: 'Copiar dirección' })).not.toBeNull();
    await click();
    expect(success).toHaveBeenCalledWith('Copiado.');

    copyText.mockResolvedValue(false);
    await click();
    expect(failure).toHaveBeenCalledWith('No se pudo copiar.');
});
