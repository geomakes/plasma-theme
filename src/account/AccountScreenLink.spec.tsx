import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AccountScreenLink } from './AccountScreenLink';

const registered = vi.hoisted(() => new Set<string>());

vi.mock('../shell/destinations', () => ({
    isRegisteredScreen: ({ extension, screen: name }: { readonly extension: string; readonly screen: string }) =>
        registered.has(`${extension}:${name}`),
}));

vi.mock('../core/panelHost', () => ({
    PanelLink: ({ destination, exact, ...props }: { readonly destination: object; readonly exact: boolean }) => (
        <a {...props} href='#in-place' data-destination={JSON.stringify(destination)} data-exact={exact} />
    ),
}));

beforeEach(() => registered.clear());
afterEach(() => cleanup());

test.each(['security', 'oauth'] as const)('%s navigates in place through the panel router', (name) => {
    registered.add(`plasma-theme:account-${name}`);
    render(
        <AccountScreenLink screen={name} className='tab' aria-current='page'>
            Tab
        </AccountScreenLink>
    );

    const link = screen.getByRole('link', { name: 'Tab' });
    expect(link.dataset.destination).toBe(`{"extension":"plasma-theme","screen":"account-${name}"}`);
    expect(link.dataset.exact).toBe('true');
    expect(link.className).toBe('tab');
    expect(link.getAttribute('aria-current')).toBe('page');
});

test('without the registered screen it loads the path', () => {
    render(<AccountScreenLink screen='oauth'>Tab</AccountScreenLink>);

    const link = screen.getByRole('link', { name: 'Tab' });
    expect(link.getAttribute('href')).toBe('/account/oauth');
    expect(link.dataset.destination).toBeUndefined();
});
