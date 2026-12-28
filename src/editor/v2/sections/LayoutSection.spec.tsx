import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render as renderBare, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import {
    LOGIN_PAGE_OPTIONS,
    LOGIN_PANEL_OPTIONS,
    POWER_DOCK_OPTIONS,
    SERVER_CARD_OPTIONS,
    SIDEBAR_ITEM_OPTIONS,
    STAT_CARD_OPTIONS,
} from '../../editorModel';
import {
    EMPTY_THEME,
    enter,
    fieldValue,
    flip,
    isOn,
    optionValues,
    sectionProps,
    unhandledRejectionsOf,
} from '../testSupport';
import LayoutSection from './LayoutSection';

// The Login Art Gallery of the Shell & Grid tab loads itself; this spec is about the settings around it.
vi.mock('../../editorApi', () => ({
    fetchLoginGallery: vi.fn(async () => ({ images: [], max: 24 })),
    uploadLoginGalleryImage: vi.fn(),
    removeLoginGalleryImage: vi.fn(),
}));

function render(ui: ReactElement) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    return renderBare(ui, {
        wrapper: ({ children }: { readonly children: ReactNode }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    });
}

afterEach(() => cleanup());

const checkedRadios = (group: string) =>
    within(screen.getByRole('radiogroup', { name: group }))
        .getAllByRole('radio')
        .filter((radio) => radio.getAttribute('aria-checked') === 'true')
        .map((radio) => radio.textContent);
const listed = (list: string) =>
    within(screen.getByRole('list', { name: list }))
        .getAllByRole('listitem')
        .map((item) => item.textContent);
const selectors = [
    ['Stat card style', 'stat_card', STAT_CARD_OPTIONS],
    [/^Power actions/i, 'power_dock', POWER_DOCK_OPTIONS],
    ['Sidebar item style', 'sidebar_item_style', SIDEBAR_ITEM_OPTIONS],
] as const;

describe('Layout & Backgrounds: Shell & Grid', () => {
    test.each([
        ['Sidebar (Default)', 'sidebar'],
        ['Top Navbar', 'topbar'],
        ['Floating Rail', 'rail'],
        ['Bottom Dock', 'dock'],
    ])('the shell "%s" stores %s and shows as the only choice', (label, value) => {
        const props = sectionProps({ tab: 'shell', theme: { shell_style: value } });
        render(<LayoutSection {...props} />);

        expect(checkedRadios('Panel Shell Style')).toEqual([label]);
        fireEvent.click(screen.getByRole('radio', { name: label }));
        expect(props.onTheme).toHaveBeenCalledExactlyOnceWith({ shell_style: value });
    });

    test.each([
        ['Stacked', 'stacked'],
        ['2 Columns', 'two'],
        ['3 Columns', 'three'],
    ])('the server grid "%s" stores %s and shows as the only choice', (label, value) => {
        const props = sectionProps({ tab: 'shell', theme: { dashboard_grid: value } });
        render(<LayoutSection {...props} />);

        expect(checkedRadios('Server Card Grid')).toEqual([label]);
        fireEvent.click(screen.getByRole('radio', { name: label }));
        expect(props.onTheme).toHaveBeenCalledExactlyOnceWith({ dashboard_grid: value });
    });

    test.each([
        ['Server card style', 'server_card', SERVER_CARD_OPTIONS],
        ...selectors,
        ['Login page layout', 'login_page', LOGIN_PAGE_OPTIONS],
        ['Login panel background', 'login_panel_bg_type', LOGIN_PANEL_OPTIONS],
    ] as const)('"%s" offers every value the panel accepts for %s', (label, key, options) => {
        const props = sectionProps({ tab: 'shell' });
        render(<LayoutSection {...props} />);

        const select = screen.getByLabelText<HTMLSelectElement>(label);
        const values = [...select.options].map((option) => option.value);
        expect(values).toHaveLength(options.length);
        expect(new Set(values)).toEqual(new Set(options.map(({ value }) => value)));
        const other = values.find((value) => value !== select.value) as string;
        fireEvent.change(select, { target: { value: other } });
        expect(props.onTheme).toHaveBeenCalledExactlyOnceWith({ [key]: other });
    });

    test('option values are shown as words', () => {
        render(<LayoutSection {...sectionProps({ tab: 'shell' })} />);

        expect(screen.getByRole('option', { name: 'Gradient no border' })).not.toBeNull();
        expect(optionValues('Login page layout')).toContain('split_left');
    });

    test('the login panel image is uploaded by the same field as the other pictures', () => {
        const props = sectionProps({ tab: 'shell' });
        render(<LayoutSection {...props} />);
        const image = new File(['x'], 'login.png', { type: 'image/png' });

        fireEvent.change(screen.getByLabelText('Login panel image'), { target: { files: [image] } });
        expect(props.onImage).toHaveBeenCalledExactlyOnceWith('login_panel_bg_image', image);
    });

    test('turns the stat row off', () => {
        const props = sectionProps({ tab: 'shell' });
        render(<LayoutSection {...props} />);

        flip('5-Tile Stat Row (IP, CPU, RAM, Disk, Net)');
        expect(props.onTheme).toHaveBeenCalledExactlyOnceWith({ stat_tiles: false });
    });

    test('the Login Art Gallery sits with the other login choices, and only there', async () => {
        render(<LayoutSection {...sectionProps({ tab: 'shell' })} />);

        expect(screen.getByRole('heading', { name: 'Login Art Gallery' })).not.toBeNull();
        expect(screen.getByLabelText('Add sign-in gallery images')).not.toBeNull();
        await waitFor(() => expect(screen.getByText('No gallery art yet')).not.toBeNull());

        cleanup();
        render(<LayoutSection {...sectionProps({ tab: 'backgrounds' })} />);
        expect(screen.queryByRole('heading', { name: 'Login Art Gallery' })).toBeNull();
    });

    test('quick actions keep the stored order, add the missing ones and store a new order', () => {
        const props = sectionProps({ tab: 'shell', theme: { quick_actions_order: ' deploy , ,custom' } });
        render(<LayoutSection {...props} />);

        expect(listed('Quick actions order')).toEqual([
            'Deploy Server#1',
            'custom#2',
            'Contact Support#3',
            'Billing Area#4',
            'Community#5',
        ]);
        fireEvent.click(screen.getByRole('button', { name: 'Move Contact Support up' }));
        expect(props.onTheme).toHaveBeenCalledExactlyOnceWith({
            quick_actions_order: 'deploy,support,custom,billing,community',
        });
    });

    test('settings without a value show the manifest defaults', () => {
        render(<LayoutSection {...sectionProps({ tab: 'shell', theme: EMPTY_THEME })} />);

        expect(checkedRadios('Panel Shell Style')).toEqual(['Sidebar (Default)']);
        expect(checkedRadios('Server Card Grid')).toEqual(['2 Columns']);
        expect(fieldValue('Server card style')).toBe('default');
        expect(fieldValue('Stat card style')).toBe('default');
        expect(fieldValue('Power actions (Start / Restart / Stop / Kill)')).toBe('sidebar');
        expect(fieldValue('Sidebar item style')).toBe('default');
        expect(fieldValue('Login page layout')).toBe('split_left');
        expect(fieldValue('Login panel background')).toBe('image');
        expect(listed('Quick actions order')[0]).toBe('Contact Support#1');
    });
});

describe('Layout & Backgrounds: Console', () => {
    test.each([
        ['Right (Default)', 'right'],
        ['Below Console', 'below'],
        ['Above Console', 'above'],
        ['Terminal Only', 'terminal'],
    ])('the live usage position "%s" stores %s and shows as the only choice', (label, value) => {
        const props = sectionProps({ tab: 'console', theme: { live_usage_position: value } });
        render(<LayoutSection {...props} />);

        expect(checkedRadios('Live Usage Card Position')).toEqual([label]);
        fireEvent.click(screen.getByRole('radio', { name: label }));
        expect(props.onTheme).toHaveBeenCalledExactlyOnceWith({ live_usage_position: value });
    });

    test('graphs that are off come last; switching one on appends it and off removes it', () => {
        const props = sectionProps({ tab: 'console', theme: { live_usage_graphs: 'network,cpu' } });
        render(<LayoutSection {...props} />);

        expect(listed('Live usage graphs')).toEqual(['Network in/out', 'CPU', 'Memory']);
        expect(isOn('Show CPU')).toBe(true);
        expect(isOn('Show Memory')).toBe(false);
        flip('Show Memory');
        expect(props.onTheme).toHaveBeenLastCalledWith({ live_usage_graphs: 'network,cpu,memory' });
        flip('Show CPU');
        expect(props.onTheme).toHaveBeenLastCalledWith({ live_usage_graphs: 'network' });
    });

    test('switching the last graph off stores "none", not an empty value that would mean all', () => {
        const props = sectionProps({ tab: 'console', theme: { live_usage_graphs: 'cpu' } });
        render(<LayoutSection {...props} />);

        flip('Show CPU');
        expect(props.onTheme).toHaveBeenLastCalledWith({ live_usage_graphs: 'none' });
    });

    test('reordering the graphs keeps the ones that are off out of the setting', () => {
        const props = sectionProps({ tab: 'console', theme: { live_usage_graphs: 'network,cpu' } });
        render(<LayoutSection {...props} />);

        fireEvent.click(screen.getByRole('button', { name: 'Move CPU up' }));
        expect(props.onTheme).toHaveBeenLastCalledWith({ live_usage_graphs: 'cpu,network' });
    });

    test.each(selectors)('"%s" stores %s', (label, key, options) => {
        const props = sectionProps({ tab: 'console' });
        render(<LayoutSection {...props} />);

        const last = options.at(-1)?.value as string;
        fireEvent.change(screen.getByLabelText(label), { target: { value: last } });
        expect(props.onTheme).toHaveBeenCalledExactlyOnceWith({ [key]: last });
    });

    test('turns the stat row off and sets the font size as a number', () => {
        const props = sectionProps({ tab: 'console' });
        render(<LayoutSection {...props} />);

        flip('5-Tile Stat Row (IP, CPU, RAM, Disk, Net)');
        expect(props.onTheme).toHaveBeenLastCalledWith({ stat_tiles: false });
        expect(screen.getByText('13px')).not.toBeNull();
        enter('Console Font Size', '15');
        expect(props.onTheme).toHaveBeenLastCalledWith({ console_font_size: 15 });
    });

    test('edits the side console', () => {
        const props = sectionProps({ tab: 'console', provider: { side_console_enabled: false } });
        render(<LayoutSection {...props} />);

        flip('Enable side console');
        expect(props.onProvider).toHaveBeenLastCalledWith('side_console_enabled', true);
        enter('Side console label', 'Terminal');
        expect(props.onProvider).toHaveBeenLastCalledWith('side_console_label', 'Terminal');
        enter('Side console position', 'left');
        expect(props.onProvider).toHaveBeenLastCalledWith('side_console_position', 'left');
        expect(screen.getByText('380px')).not.toBeNull();
        enter('Side console width', '500');
        expect(props.onProvider).toHaveBeenLastCalledWith('side_console_width', '500');
        flip('Open by default');
        expect(props.onProvider).toHaveBeenLastCalledWith('side_console_default_open', true);
        flip('Hide on the console page');
        expect(props.onProvider).toHaveBeenLastCalledWith('side_console_hide_on_console', false);
    });

    test('settings without a value show the manifest defaults', () => {
        render(<LayoutSection {...sectionProps({ tab: 'console', theme: EMPTY_THEME })} />);

        expect(checkedRadios('Live Usage Card Position')).toEqual(['Right (Default)']);
        expect(listed('Live usage graphs')).toEqual(['CPU', 'Memory', 'Network in/out']);
        expect(isOn('Show Network in/out')).toBe(true);
        expect(fieldValue('Console Font Size')).toBe('13');
        expect(fieldValue('Stat card style')).toBe('default');
        expect(fieldValue('Power Actions (Start / Restart / Stop / Kill)')).toBe('sidebar');
        expect(fieldValue('Sidebar item style')).toBe('default');
    });
});

describe('Layout & Backgrounds: Backgrounds', () => {
    const image = new File(['x'], 'bg.png', { type: 'image/png' });
    const choose = (label: string, files: readonly File[]) =>
        fireEvent.change(screen.getByLabelText(label), { target: { files } });

    test.each([
        ['Auth pages background', 'auth_background_image'],
        ['Home page background', 'home_background_image'],
    ])('%s: uploads a chosen file, ignores a cancelled picker', (label, key) => {
        const props = sectionProps({ tab: 'backgrounds' });
        render(<LayoutSection {...props} />);

        expect(screen.queryByRole('button', { name: 'Remove image' })).toBeNull();
        choose(label, []);
        expect(props.onImage).not.toHaveBeenCalled();
        choose(label, [image]);
        expect(props.onImage).toHaveBeenCalledExactlyOnceWith(key, image);
    });

    test.each(['auth_background_image', 'home_background_image'])('shows and removes the stored %s', (key) => {
        const props = sectionProps({ tab: 'backgrounds', theme: { [key]: 'https://cdn.example/bg.png' } });
        const { container } = render(<LayoutSection {...props} />);

        expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example/bg.png');
        fireEvent.click(screen.getByRole('button', { name: 'Remove image' }));
        expect(props.onImage).toHaveBeenCalledExactlyOnceWith(key, null);
    });

    test('a failed upload or removal, already reported by the editor, is not left unhandled', async () => {
        // Not a vi.fn(): a spy observes the promise it returns, which would handle the rejection.
        const requested: string[] = [];
        const onImage = (key: string) => {
            requested.push(key);

            return Promise.reject(new Error('Too large'));
        };
        const props = sectionProps({
            tab: 'backgrounds',
            theme: { auth_background_image: 'https://cdn.example/bg.png' },
            onImage,
        });
        render(<LayoutSection {...props} />);

        const unhandled = await unhandledRejectionsOf(() => {
            choose('Home page background', [image]);
            fireEvent.click(screen.getByRole('button', { name: 'Remove image' }));
        });
        expect(requested).toEqual(['home_background_image', 'auth_background_image']);
        expect(unhandled).toEqual([]);
    });

    test('edits both overlays, the server background and the login gradient', () => {
        const props = sectionProps({ tab: 'backgrounds' });
        render(<LayoutSection {...props} />);

        const [auth, home] = screen.getAllByLabelText<HTMLInputElement>('Overlay Darkness');
        expect([auth?.value, home?.value]).toEqual(['55', '35']);
        fireEvent.change(auth as HTMLInputElement, { target: { value: '70' } });
        expect(props.onTheme).toHaveBeenLastCalledWith({ auth_overlay_darkness: 70 });
        fireEvent.change(home as HTMLInputElement, { target: { value: '10' } });
        expect(props.onTheme).toHaveBeenLastCalledWith({ home_overlay_darkness: 10 });
        expect(screen.getByRole('tab', { name: 'Solid Surface' }).getAttribute('aria-selected')).toBe('true');
        fireEvent.click(screen.getByRole('tab', { name: 'Egg Banner Image' }));
        expect(props.onTheme).toHaveBeenLastCalledWith({ server_page_background: 'egg' });
        enter('Gradient start', '#111111');
        expect(props.onTheme).toHaveBeenLastCalledWith({ login_panel_gradient_start: '#111111' });
        enter('Gradient end', '#222222');
        expect(props.onTheme).toHaveBeenLastCalledWith({ login_panel_gradient_end: '#222222' });
    });

    test('settings without a value show the manifest defaults and empty colours', () => {
        render(<LayoutSection {...sectionProps({ tab: 'backgrounds', theme: EMPTY_THEME })} />);

        expect(screen.getAllByLabelText<HTMLInputElement>('Overlay Darkness').map(({ value }) => value)).toEqual([
            '55',
            '35',
        ]);
        expect(screen.getByRole('tab', { name: 'Solid Surface' }).getAttribute('aria-selected')).toBe('true');
        expect(fieldValue('Gradient start')).toBe('');
        expect(fieldValue('Gradient end')).toBe('');
    });
});
