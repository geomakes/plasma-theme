import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { themeSettingsSchema } from '../../core/themeSettings';
import { DEFAULT_THEME_FORM, PALETTE_PRESETS, presetColours } from '../editorModel';
import type { SectionProps } from './types';
import BrandingSection from './sections/BrandingSection';
import { EMPTY_THEME, enter, fieldValue, flip, sectionProps, unhandledRejectionsOf } from './testSupport';

// The egg artwork panel has its own spec; here it only shows that its tab opens it with the search.
vi.mock('./sections/eggs/EggImagesPanel', () => ({
    default: ({ search }: { readonly search: string }) => <div>Egg images for “{search}”</div>,
}));

const props = (): SectionProps => sectionProps({ tab: 'colors' });

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
});

describe('the Default preset', () => {
    test('is the original Plasma palette (the theme manifest defaults) and the form defaults match it', () => {
        const preset = PALETTE_PRESETS[0];
        expect(preset?.id).toBe('default');
        expect(preset?.label).toBe('Default');
        expect(preset?.dark).toEqual([
            '#dc2626',
            '#7dd3fc',
            '#262b31',
            '#f3f4f6',
            '#9ca3af',
            '#ffffff',
            '#0b0d10',
            '#14171c',
        ]);
        expect(preset?.light).toEqual([
            '#b31919',
            '#04628a',
            '#dfe2e7',
            '#14171c',
            '#565c67',
            '#ffffff',
            '#f5f6f8',
            '#ffffff',
        ]);
        expect(DEFAULT_THEME_FORM.dark_primary).toBe('#dc2626');
        expect(DEFAULT_THEME_FORM.light_primary).toBe('#b31919');
        // The purple palette is still available as Dracula.
        expect(PALETTE_PRESETS.find((entry) => entry.id === 'dracula')?.dark[0]).toBe('#bd93f9');
    });
});

/** WCAG 2 contrast ratio of two `#rrggbb` colours. */
function contrast(first: string, second: string): number {
    const luminance = (hex: string): number => {
        const channel = (start: number): number => {
            const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;

            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        };

        return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
    };
    const [dark = 0, light = 0] = [luminance(first), luminance(second)].sort((a, b) => a - b);

    return (light + 0.05) / (dark + 0.05);
}

describe('the default light palette', () => {
    const {
        light_primary,
        light_secondary,
        light_muted,
        light_base,
        light_inverted,
        light_background,
        light_background_secondary,
    } = DEFAULT_THEME_FORM;

    test.each([light_primary, light_secondary, light_muted, light_base].map(String))(
        '%s reads as text on the canvas and on cards (WCAG AA)',
        (colour) => {
            expect(contrast(colour, String(light_background))).toBeGreaterThanOrEqual(4.5);
            expect(contrast(colour, String(light_background_secondary))).toBeGreaterThanOrEqual(4.5);
        }
    );

    test('the text on a primary button is readable', () => {
        expect(contrast(String(light_inverted), String(light_primary))).toBeGreaterThanOrEqual(4.5);
    });

    test('the form and the stored-setting fallbacks match the manifest for every setting', () => {
        const manifest = JSON.parse(readFileSync('extension.json', 'utf8')) as {
            theme: { settings: Record<string, { default?: unknown }> };
        };
        const fallbacks = themeSettingsSchema.parse({}) as Record<string, unknown>;

        for (const [key, setting] of Object.entries(manifest.theme.settings)) {
            const expected = setting.default ?? null;
            expect(DEFAULT_THEME_FORM[key as keyof typeof DEFAULT_THEME_FORM], `form ${key}`).toBe(expected);
            expect(fallbacks[key], `fallback ${key}`).toBe(expected);
        }
    });
});

describe('Branding & Appearance section', () => {
    test('renders the presets and palette tabs, applies a preset and switches tabs', () => {
        const p = props();
        render(<BrandingSection {...p} />);

        expect(screen.getByText('Presets')).not.toBeNull();
        expect(screen.getByText('Panel Color Palette')).not.toBeNull();
        // One button per preset card (plus the Create action and the colour mode segment).
        expect(screen.getAllByRole('button', { name: /Crimson|Midnight|Ocean/ }).length).toBeGreaterThanOrEqual(3);
        expect(PALETTE_PRESETS.length).toBeGreaterThanOrEqual(6);

        fireEvent.click(screen.getByRole('button', { name: 'Crimson' }));
        expect(p.onTheme).toHaveBeenCalledTimes(1);
        const patch = (p.onTheme as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0] as Record<
            string,
            string
        >;
        expect(patch.dark_primary).toMatch(/^#/);
        expect(patch.light_background).toMatch(/^#/);

        expect(screen.getByText('Panel Color Palette')).not.toBeNull();
    });

    test('renders the palette tokens as preset-style rectangle swatches (no native circle pickers)', () => {
        const p = props();
        render(<BrandingSection {...p} />);

        const swatches = document.querySelectorAll<HTMLElement>('[data-plasma-token-swatch]');
        // Dark palette: 4 surfaces + 6 brand + 4 status tokens.
        expect(swatches.length).toBe(14);

        // Non-editable token: colour fill in the rectangle, no input.
        const elevatedRow = screen.getByText('Elevated').parentElement?.parentElement as HTMLElement;
        const elevatedSwatch = elevatedRow.querySelector<HTMLElement>('[data-plasma-token-swatch]') as HTMLElement;
        expect(elevatedSwatch.style.backgroundColor).toBe('rgb(29, 33, 40)');
        expect(elevatedSwatch.querySelector('input')).toBeNull();

        // Editable token: the rectangle hosts the (visually hidden) native colour input, so the
        // browser picker chrome never renders inside the swatch.
        const primaryRow = screen.getByText('Primary', { selector: 'span' }).parentElement
            ?.parentElement as HTMLElement;
        const primarySwatch = primaryRow.querySelector<HTMLElement>('[data-plasma-token-swatch]') as HTMLElement;
        const picker = primarySwatch.querySelector<HTMLInputElement>('input[type="color"]') as HTMLInputElement;
        expect(picker).not.toBeNull();
        expect(picker.getAttribute('aria-label')).toBe('Primary colour');
        expect(picker.className).toContain('opacity-0');

        fireEvent.change(picker, { target: { value: '#112233' } });
        expect(p.onTheme).toHaveBeenLastCalledWith({ dark_primary: '#112233' });

        fireEvent.change(screen.getByLabelText('Primary hex'), { target: { value: '#aabbcc' } });
        expect(p.onTheme).toHaveBeenLastCalledWith({ dark_primary: '#aabbcc' });
    });

    test('switching the palette mode swaps the token set and keeps the swatch count consistent', () => {
        render(<BrandingSection {...props()} />);

        fireEvent.click(screen.getByRole('tab', { name: 'Light' }));

        expect(screen.getByText('On Primary')).not.toBeNull();
        // Light palette: 4 surfaces + 5 brand + 3 status tokens.
        expect(document.querySelectorAll('[data-plasma-token-swatch]').length).toBe(12);
    });
});

describe('the palette editor', () => {
    test.each([
        ['Dark', 'Surface', 'dark_background'],
        ['Dark', 'Container', 'dark_background_secondary'],
        ['Dark', 'Outline', 'dark_neutral'],
        ['Dark', 'Primary', 'dark_primary'],
        ['Dark', 'Secondary', 'dark_secondary'],
        ['Dark', 'On Surface', 'dark_base'],
        ['Dark', 'Muted Text', 'dark_muted'],
        ['Dark', 'Inverted', 'dark_inverted'],
        ['Light', 'Surface', 'light_background'],
        ['Light', 'Container', 'light_background_secondary'],
        ['Light', 'Outline', 'light_neutral'],
        ['Light', 'Primary', 'light_primary'],
        ['Light', 'On Primary', 'light_inverted'],
        ['Light', 'Secondary', 'light_secondary'],
        ['Light', 'On Surface', 'light_base'],
        ['Light', 'Muted Text', 'light_muted'],
    ] as const)('%s: "%s" shows and edits %s', (mode, label, key) => {
        const p = props();
        render(<BrandingSection {...p} />);
        fireEvent.click(screen.getByRole('tab', { name: mode }));

        expect(p.onPreview).toHaveBeenCalledExactlyOnceWith({ scheme: mode.toLowerCase() });
        expect(fieldValue(`${label} hex`)).toBe(DEFAULT_THEME_FORM[key]);
        expect(fieldValue(`${label} colour`)).toBe(DEFAULT_THEME_FORM[key]);
        enter(`${label} colour`, '#123456');
        expect(p.onTheme).toHaveBeenCalledExactlyOnceWith({ [key]: '#123456' });
    });

    test('the primary text swatch is the primary colour mixed 30% with white', () => {
        render(<BrandingSection {...sectionProps({ tab: 'colors', theme: { dark_primary: '#000000' } })} />);

        expect(screen.getByText('#4D4D4D')).not.toBeNull();
    });

    test('a colour that is not #rrggbb stays as text while the native picker shows black', () => {
        render(<BrandingSection {...sectionProps({ tab: 'colors', theme: { dark_primary: 'oklch(0.6 0.2 20)' } })} />);

        expect(fieldValue('Primary hex')).toBe('oklch(0.6 0.2 20)');
        expect(fieldValue('Primary colour')).toBe('#000000');
        expect(screen.getByText('OKLCH(0.6 0.2 20)')).not.toBeNull();
    });

    test('a theme without values shows empty colours in both schemes and the default radius and font', () => {
        render(<BrandingSection {...sectionProps({ tab: 'colors', theme: EMPTY_THEME })} />);
        const hexValues = () => screen.getAllByLabelText<HTMLInputElement>(/ hex$/).map(({ value }) => value);

        expect(hexValues()).toEqual(Array(8).fill(''));
        fireEvent.click(screen.getByRole('tab', { name: 'Light' }));
        expect(hexValues()).toEqual(Array(8).fill(''));
        expect(fieldValue('Border Radius')).toBe('12');
        expect(fieldValue('Primary Font Family')).toBe('plus-jakarta-sans');
    });

    test('edits the radius as a number and the font family', () => {
        const p = props();
        render(<BrandingSection {...p} />);

        enter('Border Radius', '4');
        expect(p.onTheme).toHaveBeenLastCalledWith({ border_radius: 4 });
        enter('Primary Font Family', 'inter');
        expect(p.onTheme).toHaveBeenLastCalledWith({ font_family: 'inter' });
    });
});

describe('custom presets', () => {
    const STORAGE_KEY = 'plasma-editor-custom-presets';
    const create = (name: string) => {
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        enter('Custom preset name', name);
        fireEvent.click(screen.getByRole('button', { name: 'Save Preset' }));
    };

    test('only the preset that equals the draft is marked as applied', () => {
        render(<BrandingSection {...props()} />);

        const pressed = screen.getAllByRole('button', { pressed: true }).map((button) => button.getAttribute('title'));
        expect(pressed).toEqual(['Default']);
    });

    test('saves the current 16 colours under a trimmed name, applies them later and survives a remount', () => {
        const dracula = PALETTE_PRESETS.find(({ id }) => id === 'dracula')!;
        const p = sectionProps({ tab: 'colors', theme: presetColours(dracula) });
        const view = render(<BrandingSection {...p} />);
        create('  Nightfall ');

        expect(screen.queryByLabelText('Custom preset name')).toBeNull();
        view.unmount();
        render(<BrandingSection {...p} />);
        fireEvent.click(screen.getByRole('button', { name: 'Nightfall' }));
        expect(p.onTheme).toHaveBeenCalledExactlyOnceWith(presetColours(dracula));
        expect(screen.getByRole('button', { name: 'Nightfall' }).getAttribute('aria-pressed')).toBe('true');
    });

    test('colours without a value are saved as black', () => {
        const p = sectionProps({ tab: 'colors', theme: EMPTY_THEME });
        render(<BrandingSection {...p} />);
        create('Blank');
        fireEvent.click(screen.getByRole('button', { name: 'Blank' }));

        const colours = Object.values(vi.mocked(p.onTheme).mock.lastCall?.[0] ?? {});
        expect(colours).toEqual(Array(16).fill('#000000'));
    });

    test('a blank name saves nothing and keeps the form open', () => {
        render(<BrandingSection {...props()} />);
        create('   ');

        expect(screen.getByLabelText('Custom preset name')).not.toBeNull();
        expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        expect(screen.queryByLabelText('Custom preset name')).toBeNull();
    });

    test('deletes one custom preset and leaves the others; the built-in ones have no delete button', () => {
        const stored = ['One', 'Two'].map((label) => ({ id: `custom-${label}`, label, dark: [], light: [] }));
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
        render(<BrandingSection {...props()} />);

        expect(screen.getAllByRole('button', { name: /^Delete preset/ })).toHaveLength(2);
        fireEvent.click(screen.getByRole('button', { name: 'Delete preset One' }));
        expect(screen.queryByRole('button', { name: 'One' })).toBeNull();
        expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '')).toEqual([stored[1]]);
    });

    test.each([
        ['is not JSON', '{broken'],
        ['is not a list', '{"id":"custom-x"}'],
        ['lists incomplete entries', '[null, 3, {"id":"a"}, {"id":"a","label":"b"}, {"id":"a","label":"b","dark":[]}]'],
    ])('stored data that %s is ignored', (_reason, raw) => {
        window.localStorage.setItem(STORAGE_KEY, raw);
        render(<BrandingSection {...props()} />);

        expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(PALETTE_PRESETS.length - 1);
        expect(screen.queryByRole('button', { name: /^Delete preset/ })).toBeNull();
    });

    test('a preset still works for the session when the browser refuses to store it', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('Denied', 'SecurityError');
        });
        render(<BrandingSection {...props()} />);
        create('Private');

        expect(screen.getByRole('button', { name: 'Private' })).not.toBeNull();
        expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    });
});

describe('Site Identity', () => {
    const logo = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' });
    const choose = (label: string, files: readonly File[]) =>
        fireEvent.change(screen.getByLabelText(label), { target: { files } });

    test('edits the names, the community links and the panel chrome', () => {
        const p = sectionProps({ tab: 'identity', provider: { site_name: 'Old name' } });
        render(<BrandingSection {...p} />);

        expect(fieldValue('Site Name')).toBe('Old name');
        enter('Site Name', 'Hosting');
        expect(p.onProvider).toHaveBeenLastCalledWith('site_name', 'Hosting');
        enter('Copyright Text', '© Us');
        expect(p.onProvider).toHaveBeenLastCalledWith('copyright_text', '© Us');
        enter('Discord Invite Link', 'https://discord.gg/x');
        expect(p.onProvider).toHaveBeenLastCalledWith('discord_invite_link', 'https://discord.gg/x');
        flip('Show Discord Icon');
        expect(p.onProvider).toHaveBeenLastCalledWith('show_discord_navbar', true);
        flip('Show top bar');
        expect(p.onProvider).toHaveBeenLastCalledWith('show_topbar', false);
        flip('Show support link');
        expect(p.onProvider).toHaveBeenLastCalledWith('show_email_navbar', false);
        enter('Support link', 'mailto:help@example.com');
        expect(p.onProvider).toHaveBeenLastCalledWith('support_link', 'mailto:help@example.com');
    });

    test.each([
        ['Dark Mode Logo', 'logo_dark'],
        ['Light Mode Logo', 'logo_light'],
        ['Favicon', 'favicon'],
    ])('%s: uploads a chosen file, ignores a cancelled picker and removes the stored image', async (label, key) => {
        const p = sectionProps({ tab: 'identity' });
        const { container, rerender } = render(<BrandingSection {...p} />);

        expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
        choose(label, []);
        expect(p.onImage).not.toHaveBeenCalled();
        await act(async () => void choose(label, [logo]));
        expect(p.onImage).toHaveBeenCalledExactlyOnceWith(key, logo);

        rerender(<BrandingSection {...p} theme={{ ...p.theme, [key]: 'https://cdn.example/logo.svg' }} />);
        expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example/logo.svg');
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Remove' })));
        expect(p.onImage).toHaveBeenLastCalledWith(key, null);
    });

    test('blocks a second upload while one is running', async () => {
        let finish = () => {};
        const onImage = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
        render(<BrandingSection {...sectionProps({ tab: 'identity', onImage })} />);
        const favicon = screen.getByLabelText<HTMLInputElement>('Favicon');

        choose('Dark Mode Logo', [logo]);
        expect(favicon.disabled).toBe(true);
        await act(async () => finish());
        expect(favicon.disabled).toBe(false);
    });

    test('a failed upload, already reported by the editor, frees the fields and is not left unhandled', async () => {
        // Not a vi.fn(): a spy observes the promise it returns, which would handle the rejection.
        const onImage = () => Promise.reject(new Error('Too large'));
        render(<BrandingSection {...sectionProps({ tab: 'identity', onImage })} />);

        const unhandled = await act(() => unhandledRejectionsOf(() => choose('Favicon', [logo])));
        expect(unhandled).toEqual([]);
        expect(screen.getByLabelText<HTMLInputElement>('Favicon').disabled).toBe(false);
    });
});

test('the Egg Images tab opens the artwork panel with the search', () => {
    render(<BrandingSection {...sectionProps({ tab: 'eggs', search: 'paper' })} />);

    expect(screen.getByText('Egg images for “paper”')).not.toBeNull();
    expect(screen.queryByText('Presets')).toBeNull();
});
