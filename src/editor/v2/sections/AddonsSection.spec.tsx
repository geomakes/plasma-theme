import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import AddonsSection from './AddonsSection';

afterEach(() => cleanup());

test('says there are no addons, without articles, prices or buttons that lead nowhere', () => {
    const { container } = render(<AddonsSection />);

    expect(screen.getByRole('heading', { level: 1, name: 'Plasma Addons' })).not.toBeNull();
    expect(screen.getByText('No addons available')).not.toBeNull();
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(container.textContent).not.toContain('$');
});
