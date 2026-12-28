import { Check, CloudUpload, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FONT_OPTIONS } from '../../../core/fonts';
import { PALETTE_PRESETS, fieldElementId, presetColours, presetIsActive, type PalettePreset } from '../../editorModel';
import { CardAction, EditorCard, Segmented, SliderSetting, TextSetting, ToggleSetting } from '../kit';
import type { SectionProps } from '../types';
import EggImagesPanel from './eggs/EggImagesPanel';
import { cn } from '../../../ui/cn';
import { PlasmaMark } from '../../../ui/PlasmaMark';

/*
 * Branding & Appearance — the Stitch screen: three sub-tabs (Colors & Type, Site Identity, Egg
 * Images) over the palette, presets, radius, typeface, site identity and the egg artwork.
 */

const CUSTOM_PRESETS_KEY = 'plasma-editor-custom-presets';

interface CustomPreset {
    readonly id: string;
    readonly label: string;
    readonly dark: readonly string[];
    readonly light: readonly string[];
}

function loadCustomPresets(): readonly CustomPreset[] {
    try {
        const raw = window.localStorage.getItem(CUSTOM_PRESETS_KEY);
        if (raw === null) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];

        return parsed.filter(
            (entry): entry is CustomPreset =>
                typeof entry === 'object' &&
                entry !== null &&
                'id' in entry &&
                'label' in entry &&
                'dark' in entry &&
                'light' in entry
        );
    } catch {
        return [];
    }
}

function storeCustomPresets(presets: readonly CustomPreset[]): void {
    try {
        window.localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(presets));
    } catch {
        // Private mode: the preset lives in memory for this session.
    }
}

type BrandingTab = 'colors' | 'identity' | 'eggs';

interface TokenDef {
    readonly label: string;
    readonly value: string;
    readonly editable?: boolean;
    readonly onChange?: (value: string) => void;
}

/**
 * The dark "Primary Text" token is color-mix(in oklab, primary 70%, white): this is the same tint
 * in sRGB, enough for the palette swatch and its hex label.
 */
function primaryTextTint(primary: string): string {
    const hex = primary.trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(hex)) return primary;
    const parts = [0, 2, 4].map((index) =>
        Math.round(Number.parseInt(hex.slice(index, index + 2), 16) * 0.7 + 255 * 0.3)
    );

    return '#' + parts.map((value) => value.toString(16).padStart(2, '0')).join('');
}

/**
 * Palette tokens use the same colour block as the preset cards (rounded rectangle, 1px outline)
 * instead of a 16 px circle: a 16 px swatch with `rounded-sm` (8 px) rendered as a circle and the
 * native colour input clipped into it broke the mobile layout. Editable tokens overlay the native
 * colour input on the rectangle so the browser's own picker chrome never renders.
 */
const TOKEN_SWATCH = 'block h-8 w-11 shrink-0 rounded-sm border border-light-outline dark:border-dark-outline';

function TokenRow({ label, value, editable = false, onChange }: TokenDef) {
    return (
        <div className='flex min-w-0 items-center gap-sm rounded-sm bg-light-surface px-sm py-1 dark:bg-dark-surface'>
            {editable ? (
                <span
                    data-plasma-token-swatch=''
                    className='relative block h-8 w-11 shrink-0 rounded-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-light-primary dark:has-[:focus-visible]:ring-dark-primary'
                >
                    <span
                        aria-hidden
                        className={cn(TOKEN_SWATCH, 'absolute inset-0')}
                        style={{ backgroundColor: value }}
                    />
                    <input
                        type='color'
                        aria-label={`${label} colour`}
                        value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000'}
                        onChange={(event) => onChange?.(event.currentTarget.value)}
                        className='absolute inset-0 z-10 h-full w-full cursor-pointer rounded-sm opacity-0'
                    />
                </span>
            ) : (
                <span
                    aria-hidden
                    data-plasma-token-swatch=''
                    className={TOKEN_SWATCH}
                    style={{ backgroundColor: value }}
                />
            )}
            <div className='flex min-w-0 flex-1 flex-col'>
                <span className='truncate font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                    {label}
                </span>
                {editable ? (
                    <input
                        type='text'
                        aria-label={`${label} hex`}
                        value={value}
                        maxLength={24}
                        onChange={(event) => onChange?.(event.currentTarget.value)}
                        className='w-full border-0 bg-transparent p-0 font-mono text-mono-sm text-light-on-surface-variant focus:outline-none focus:ring-0 dark:text-dark-on-surface-variant'
                    />
                ) : (
                    <span className='truncate font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {value.toUpperCase()}
                    </span>
                )}
            </div>
        </div>
    );
}

function TokenGroup({ title, tokens }: { readonly title: string; readonly tokens: readonly TokenDef[] }) {
    return (
        <div className='flex flex-col gap-xs'>
            <span className='font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {title}
            </span>
            <div className='grid grid-cols-2 gap-xs'>
                {tokens.map((token) => (
                    <TokenRow key={token.label} {...token} />
                ))}
            </div>
        </div>
    );
}

export default function BrandingSection({
    provider,
    theme,
    onProvider,
    onTheme,
    onImage,
    search,
    tab: tabValue,
    onPreview,
}: SectionProps) {
    const tab = tabValue as BrandingTab;
    const [custom, setCustom] = useState<readonly CustomPreset[]>(() => loadCustomPresets());
    const [creating, setCreating] = useState(false);
    const [presetName, setPresetName] = useState('');
    const [paletteMode, setPaletteMode] = useState<'dark' | 'light'>('dark');
    const [logoBusy, setLogoBusy] = useState<string | null>(null);

    const allPresets: readonly (PalettePreset | CustomPreset)[] = useMemo(
        () => [...PALETTE_PRESETS, ...custom],
        [custom]
    );

    const applyPreset = (preset: PalettePreset | CustomPreset) => {
        onTheme(presetColours(preset as PalettePreset));
    };

    const savePreset = () => {
        const label = presetName.trim();
        if (label === '') return;
        const preset: CustomPreset = {
            id: `custom-${Date.now().toString(36)}`,
            label,
            dark: Array.from({ length: 8 }, (_, index) =>
                String(
                    theme[
                        `dark_${['primary', 'secondary', 'neutral', 'base', 'muted', 'inverted', 'background', 'background_secondary'][index]}` as keyof typeof theme
                    ] ?? '#000000'
                )
            ),
            light: Array.from({ length: 8 }, (_, index) =>
                String(
                    theme[
                        `light_${['primary', 'secondary', 'neutral', 'base', 'muted', 'inverted', 'background', 'background_secondary'][index]}` as keyof typeof theme
                    ] ?? '#000000'
                )
            ),
        };
        const next = [...custom, preset];
        setCustom(next);
        storeCustomPresets(next);
        setPresetName('');
        setCreating(false);
    };

    const removePreset = (id: string) => {
        const next = custom.filter((entry) => entry.id !== id);
        setCustom(next);
        storeCustomPresets(next);
    };

    const uploadLogo = async (key: 'logo_dark' | 'logo_light' | 'favicon', file: File | null) => {
        setLogoBusy(key);
        try {
            await onImage(key, file);
        } catch {
            // The editor has already reported the failure.
        } finally {
            setLogoBusy(null);
        }
    };

    const logoField = (key: 'logo_dark' | 'logo_light' | 'favicon', label: string) => {
        const value = typeof theme[key] === 'string' && theme[key] !== '' ? String(theme[key]) : null;

        return (
            <div id={fieldElementId(key)} className='flex flex-col gap-xs'>
                <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                    {label}
                </span>
                <label className='flex h-16 cursor-pointer items-center justify-center gap-sm rounded-sm border border-dashed border-light-outline bg-light-surface text-light-on-surface-variant transition-colors hover:border-light-primary/60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant'>
                    {value !== null ? (
                        <img src={value} alt='' className='h-10 max-w-[160px] object-contain' />
                    ) : (
                        <>
                            <PlasmaMark />
                            <CloudUpload className='size-4' aria-hidden />
                            <span className='font-label text-label-sm'>Default logo · upload any image</span>
                        </>
                    )}
                    <input
                        type='file'
                        accept='image/*'
                        className='sr-only'
                        aria-label={label}
                        disabled={logoBusy !== null}
                        onChange={(event) => {
                            const file = event.currentTarget.files?.[0] ?? null;
                            event.currentTarget.value = '';
                            if (file !== null) void uploadLogo(key, file);
                        }}
                    />
                </label>
                {value !== null && (
                    <button
                        type='button'
                        onClick={() => void uploadLogo(key, null)}
                        className='inline-flex items-center gap-xs self-start font-label text-label-sm text-light-error hover:underline dark:text-dark-error'
                    >
                        <Trash2 className='size-3.5' aria-hidden /> Remove
                    </button>
                )}
            </div>
        );
    };

    const darkTokens: TokenDef[] = [
        {
            label: 'Surface',
            value: String(theme.dark_background ?? ''),
            editable: true,
            onChange: (value) => onTheme({ dark_background: value }),
        },
        {
            label: 'Container',
            value: String(theme.dark_background_secondary ?? ''),
            editable: true,
            onChange: (value) => onTheme({ dark_background_secondary: value }),
        },
        { label: 'Elevated', value: '#1D2128' },
        {
            label: 'Outline',
            value: String(theme.dark_neutral ?? ''),
            editable: true,
            onChange: (value) => onTheme({ dark_neutral: value }),
        },
    ];
    const darkBrand: TokenDef[] = [
        {
            label: 'Primary',
            value: String(theme.dark_primary ?? ''),
            editable: true,
            onChange: (value) => onTheme({ dark_primary: value }),
        },
        { label: 'Primary Text', value: primaryTextTint(String(theme.dark_primary ?? '')) },
        {
            label: 'Secondary',
            value: String(theme.dark_secondary ?? ''),
            editable: true,
            onChange: (value) => onTheme({ dark_secondary: value }),
        },
        {
            label: 'On Surface',
            value: String(theme.dark_base ?? ''),
            editable: true,
            onChange: (value) => onTheme({ dark_base: value }),
        },
        {
            label: 'Muted Text',
            value: String(theme.dark_muted ?? ''),
            editable: true,
            onChange: (value) => onTheme({ dark_muted: value }),
        },
        {
            label: 'Inverted',
            value: String(theme.dark_inverted ?? ''),
            editable: true,
            onChange: (value) => onTheme({ dark_inverted: value }),
        },
    ];
    const darkStatus: TokenDef[] = [
        { label: 'Success', value: '#4ADE80' },
        { label: 'Warning', value: '#FBBF24' },
        { label: 'Error', value: '#DC2626' },
        { label: 'Terminal', value: '#090B0E' },
    ];
    const lightTokens: TokenDef[] = [
        {
            label: 'Surface',
            value: String(theme.light_background ?? ''),
            editable: true,
            onChange: (value) => onTheme({ light_background: value }),
        },
        {
            label: 'Container',
            value: String(theme.light_background_secondary ?? ''),
            editable: true,
            onChange: (value) => onTheme({ light_background_secondary: value }),
        },
        { label: 'Elevated', value: '#ECEEF2' },
        {
            label: 'Outline',
            value: String(theme.light_neutral ?? ''),
            editable: true,
            onChange: (value) => onTheme({ light_neutral: value }),
        },
    ];
    const lightBrand: TokenDef[] = [
        {
            label: 'Primary',
            value: String(theme.light_primary ?? ''),
            editable: true,
            onChange: (value) => onTheme({ light_primary: value }),
        },
        {
            label: 'On Primary',
            value: String(theme.light_inverted ?? ''),
            editable: true,
            onChange: (value) => onTheme({ light_inverted: value }),
        },
        {
            label: 'Secondary',
            value: String(theme.light_secondary ?? ''),
            editable: true,
            onChange: (value) => onTheme({ light_secondary: value }),
        },
        {
            label: 'On Surface',
            value: String(theme.light_base ?? ''),
            editable: true,
            onChange: (value) => onTheme({ light_base: value }),
        },
        {
            label: 'Muted Text',
            value: String(theme.light_muted ?? ''),
            editable: true,
            onChange: (value) => onTheme({ light_muted: value }),
        },
    ];
    const lightStatus: TokenDef[] = [
        { label: 'Success', value: '#1A6F34' },
        { label: 'Warning', value: '#855600' },
        { label: 'Error', value: '#B31919' },
    ];

    const swatchesOf = (preset: PalettePreset | CustomPreset) => [
        preset.dark[6],
        preset.dark[2],
        preset.dark[0],
        preset.dark[1],
        preset.light[6],
    ];

    return (
        <div className='flex flex-col gap-lg p-lg'>
            {tab === 'colors' && (
                <>
                    <div className='flex flex-col gap-sm'>
                        <div className='flex items-start justify-between gap-sm'>
                            <div className='flex flex-col'>
                                <span className='font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                                    Presets
                                </span>
                                <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                    Coordinated dark and light palettes.
                                </span>
                            </div>
                            <CardAction
                                icon={<Plus className='size-4' aria-hidden />}
                                onClick={() => setCreating((open) => !open)}
                            >
                                Create
                            </CardAction>
                        </div>

                        {creating && (
                            <div className='flex flex-col gap-sm rounded-md border border-light-outline bg-light-surface p-md dark:border-dark-outline dark:bg-dark-surface'>
                                <div className='flex items-center justify-between'>
                                    <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                                        New Custom Preset
                                    </span>
                                    <span className='font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                        Local
                                    </span>
                                </div>
                                <input
                                    type='text'
                                    aria-label='Custom preset name'
                                    placeholder='e.g. Plasma Nightfall'
                                    value={presetName}
                                    onChange={(event) => setPresetName(event.currentTarget.value)}
                                    className='h-8 w-full rounded-sm border border-light-outline bg-light-surface-container px-sm font-body text-body-sm text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface'
                                />
                                <div className='flex items-center justify-between gap-sm'>
                                    <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                        Snapshots current tokens
                                    </span>
                                    <CardAction onClick={savePreset}>Save Preset</CardAction>
                                </div>
                            </div>
                        )}

                        <div className='grid grid-cols-3 gap-sm'>
                            {allPresets.map((preset) => {
                                const active = presetIsActive(theme, preset as PalettePreset);
                                const isCustom = 'id' in preset && String(preset.id).startsWith('custom-');

                                return (
                                    <div key={preset.id} className='group relative flex flex-col gap-xs'>
                                        <button
                                            type='button'
                                            onClick={() => applyPreset(preset)}
                                            aria-pressed={active}
                                            title={preset.label}
                                            className='flex flex-col gap-xs text-left'
                                        >
                                            <span
                                                className={cn(
                                                    'flex h-10 w-full overflow-hidden rounded-sm border',
                                                    active
                                                        ? 'border-light-primary dark:border-dark-primary'
                                                        : 'border-light-outline dark:border-dark-outline'
                                                )}
                                            >
                                                {swatchesOf(preset).map((colour, index) => (
                                                    <span
                                                        key={index}
                                                        className='h-full flex-1'
                                                        style={{ backgroundColor: colour }}
                                                    />
                                                ))}
                                            </span>
                                            <span className='flex min-w-0 items-center gap-xs'>
                                                <span className='truncate font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                                                    {preset.label}
                                                </span>
                                                {active && (
                                                    <Check
                                                        className='size-3.5 shrink-0 text-light-primary dark:text-dark-primary'
                                                        aria-hidden
                                                    />
                                                )}
                                            </span>
                                        </button>
                                        {isCustom && (
                                            <button
                                                type='button'
                                                aria-label={`Delete preset ${preset.label}`}
                                                onClick={() => removePreset(preset.id)}
                                                className='absolute top-1 right-1 rounded-sm opacity-0 focus-visible:opacity-100 bg-light-surface/80 p-0.5 text-light-error group-hover:opacity-100 dark:bg-dark-surface/80 dark:text-dark-error'
                                            >
                                                <Trash2 className='size-3' aria-hidden />
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <EditorCard
                        title='Panel Color Palette'
                        hint='All semantic tokens used across UI'
                        action={
                            <Segmented<'dark' | 'light'>
                                label='Color palette mode'
                                value={paletteMode}
                                onChange={(mode) => {
                                    setPaletteMode(mode);
                                    onPreview({ scheme: mode });
                                }}
                                className='w-auto shrink-0'
                                options={[
                                    { value: 'dark', label: 'Dark' },
                                    { value: 'light', label: 'Light' },
                                ]}
                            />
                        }
                    >
                        {paletteMode === 'dark' ? (
                            <>
                                <TokenGroup title='Surfaces & Borders' tokens={darkTokens} />
                                <TokenGroup title='Brand & Typography' tokens={darkBrand} />
                                <TokenGroup title='Status & Terminal' tokens={darkStatus} />
                            </>
                        ) : (
                            <>
                                <TokenGroup title='Surfaces & Borders' tokens={lightTokens} />
                                <TokenGroup title='Brand & Typography' tokens={lightBrand} />
                                <TokenGroup title='Status' tokens={lightStatus} />
                            </>
                        )}
                    </EditorCard>

                    <EditorCard title='Shape & Typography'>
                        <SliderSetting
                            fieldKey='border_radius'
                            label='Border Radius'
                            value={Number(theme.border_radius ?? 12)}
                            min={0}
                            max={24}
                            unit='px'
                            onChange={(value) => onTheme({ border_radius: value })}
                        />
                        <div id={fieldElementId('font_family')} className='flex flex-col gap-xs'>
                            <label
                                htmlFor='plasma-v2-font'
                                className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'
                            >
                                Primary Font Family
                            </label>
                            <select
                                id='plasma-v2-font'
                                className='h-9 w-full rounded-sm border border-light-outline bg-light-surface px-sm font-body text-body-sm text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface'
                                value={String(theme.font_family ?? 'plus-jakarta-sans')}
                                onChange={(event) => onTheme({ font_family: event.currentTarget.value })}
                            >
                                {FONT_OPTIONS.map((font) => (
                                    <option key={font.id} value={font.id}>
                                        {font.label} + JetBrains Mono
                                    </option>
                                ))}
                            </select>
                        </div>
                    </EditorCard>
                </>
            )}

            {tab === 'identity' && (
                <>
                    <EditorCard title='Site Identity'>
                        <TextSetting
                            fieldKey='site_name'
                            label='Site Name'
                            value={String(provider.site_name ?? '')}
                            maxLength={100}
                            placeholder='Plasma'
                            onChange={(value) => onProvider('site_name', value)}
                        />
                        {logoField('logo_dark', 'Dark Mode Logo')}
                        {logoField('logo_light', 'Light Mode Logo')}
                        {logoField('favicon', 'Favicon')}
                        <TextSetting
                            fieldKey='copyright_text'
                            label='Copyright Text'
                            value={String(provider.copyright_text ?? '')}
                            maxLength={200}
                            onChange={(value) => onProvider('copyright_text', value)}
                        />
                    </EditorCard>

                    <EditorCard title='Community'>
                        <TextSetting
                            fieldKey='discord_invite_link'
                            label='Discord Invite Link'
                            type='url'
                            value={String(provider.discord_invite_link ?? '')}
                            placeholder='https://discord.gg/your-server'
                            onChange={(value) => onProvider('discord_invite_link', value)}
                        />
                        <ToggleSetting
                            fieldKey='show_discord_navbar'
                            label='Show Discord Icon'
                            help='Display community shortcut in sidebar'
                            checked={provider.show_discord_navbar === true}
                            onChange={(value) => onProvider('show_discord_navbar', value)}
                        />
                    </EditorCard>

                    <EditorCard title='Panel Chrome'>
                        <ToggleSetting
                            fieldKey='show_topbar'
                            label='Show top bar'
                            help='The search / notifications bar across the top of the panel.'
                            checked={provider.show_topbar === true}
                            onChange={(value) => onProvider('show_topbar', value)}
                        />
                        <ToggleSetting
                            fieldKey='show_email_navbar'
                            label='Show support link'
                            help='Show the Support button in the top bar.'
                            checked={provider.show_email_navbar === true}
                            onChange={(value) => onProvider('show_email_navbar', value)}
                        />
                        <TextSetting
                            fieldKey='support_link'
                            label='Support link'
                            type='url'
                            value={String(provider.support_link ?? '')}
                            placeholder='https://support.example.com or mailto:help@example.com'
                            onChange={(value) => onProvider('support_link', value)}
                        />
                    </EditorCard>
                </>
            )}

            {tab === 'eggs' && <EggImagesPanel search={search} />}
        </div>
    );
}
