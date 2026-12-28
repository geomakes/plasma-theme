import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import IntroSplash from './IntroSplash';

afterEach(() => cleanup());

describe('Intro Splash', () => {
    test('renders the Geomakes mark, the eight wordmark letters and the Plasma Theme Editor subtitle', () => {
        const { container } = render(<IntroSplash />);

        expect(screen.getByRole('img', { name: 'Geomakes Logo' })).not.toBeNull();
        expect(screen.getByRole('heading', { name: 'GEOMAKES' })).not.toBeNull();
        expect(screen.getByText('Plasma Theme Editor')).not.toBeNull();
        expect(container.querySelectorAll('.brand-letter')).toHaveLength(8);
        expect(container.querySelectorAll('.g-tooth')).toHaveLength(9);
        expect(container.querySelector('.g-arc-draw')).not.toBeNull();
        expect(container.querySelector('.plasma-intro')?.getAttribute('data-plasma-intro')).toBe('');
        expect(screen.getByRole('status').getAttribute('aria-label')).toBe('Opening the Plasma Theme Editor');
    });

    test('the glows are groups of lights that move, never blurred shapes the browser redraws each frame', () => {
        const { container } = render(<IntroSplash />);
        const glows = [...container.querySelectorAll('.anim-blob-a, .anim-blob-b')];

        expect(glows.map((glow) => glow.querySelectorAll('.glow-lobe').length)).toEqual([3, 3, 3]);
        expect(glows.some((glow) => /\bblur-/.test(glow.outerHTML))).toBe(false);
        expect(container.querySelector('.gear-halo')?.getAttribute('aria-hidden')).toBe('true');
    });

    test('adds the leaving class while the overlay fades out', () => {
        const { container, rerender } = render(<IntroSplash />);
        expect(container.querySelector('.plasma-intro')?.className).not.toContain('plasma-intro-leave');

        rerender(<IntroSplash leaving />);
        expect(container.querySelector('.plasma-intro')?.className).toContain('plasma-intro-leave');
    });
});
