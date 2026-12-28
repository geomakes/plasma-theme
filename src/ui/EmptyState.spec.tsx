import { afterEach, expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { renderWithTheme, type RenderedView } from '@pterodactyl/sdk/testing';
import { EmptyState } from './EmptyState';
import { SkeletonGroup } from './Skeleton';

let rendered: RenderedView | undefined;

afterEach(() => {
    rendered?.unmount();
    rendered = undefined;
});

test('a bare empty state is its title and a decorative icon', () => {
    rendered = renderWithTheme(<EmptyState icon={Inbox} title='No databases' />);

    const root = rendered.container.querySelector<HTMLElement>('.plasma-empty');
    expect(root?.textContent).toBe('No databases');
    expect(root?.dataset.plasmaTone).toBe('neutral');
    expect(root?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
});

test('says what would appear here and offers the action that creates it', () => {
    rendered = renderWithTheme(
        <EmptyState
            icon={Inbox}
            title='No databases'
            description='Databases of this server appear here.'
            action={<button type='button'>Create database</button>}
            size='compact'
        />
    );

    expect(screen.getByText('Databases of this server appear here.')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Create database' })).not.toBeNull();
});

test('a group of skeletons is announced once as a busy region', () => {
    rendered = renderWithTheme(
        <SkeletonGroup label='Loading servers' className='grid'>
            <span>placeholder</span>
        </SkeletonGroup>
    );

    const region = screen.getByRole('status', { name: 'Loading servers' });
    expect(region.getAttribute('aria-busy')).toBe('true');
    expect(region.className).toBe('grid');
    expect(region.textContent).toBe('placeholder');
});
