import { CloudUpload } from 'lucide-react';
import { EditorCard, ReorderList, Segmented, SelectSetting, SliderSetting, TextSetting, ToggleSetting } from '../kit';
import { fieldElementId } from '../../editorModel';
import { LIVE_GRAPHS, graphsSetting, visibleGraphs, type LiveGraph } from '../../../overview/liveGraphs';
import LoginGalleryPanel from './login/LoginGalleryPanel';
import type { SectionProps } from '../types';
import { cn } from '../../../ui/cn';

/*
 * Layout & Backgrounds — the Stitch screen: Shell & Grid, Console and Backgrounds sub-tabs. It
 * gathers the existing component choices (server cards, docks, stat cards, sidebar items, login)
 * and the layout/background settings of the theme. The sign-in art the administrator uploads sits
 * with the other login choices, in Shell & Grid.
 */

type LayoutTab = 'shell' | 'console' | 'backgrounds';

const selectOptions = (options: readonly string[]) =>
    options.map((value) => ({ value, label: value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) }));

function ImageSetting({
    fieldKey,
    label,
    help,
    value,
    onImage,
}: {
    readonly fieldKey: 'login_panel_bg_image' | 'auth_background_image' | 'home_background_image';
    readonly label: string;
    readonly help?: string;
    readonly value: string | null;
    readonly onImage: (
        key: 'login_panel_bg_image' | 'auth_background_image' | 'home_background_image',
        file: File | null
    ) => Promise<void>;
}) {
    // The editor has already reported a failure when this promise rejects.
    const change = (file: File | null) => void onImage(fieldKey, file).catch(() => undefined);

    return (
        <div id={fieldElementId(fieldKey)} className='flex flex-col gap-xs'>
            <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>{label}</span>
            <label className='flex h-20 cursor-pointer flex-col items-center justify-center gap-xs rounded-sm border border-dashed border-light-outline bg-light-surface text-light-on-surface-variant transition-colors hover:border-light-primary/60 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant'>
                {value !== null ? (
                    <img src={value} alt='' className='h-16 w-full rounded-sm object-cover' />
                ) : (
                    <>
                        <CloudUpload className='size-5' aria-hidden />
                        <span className='font-label text-label-sm'>Drop image or click to upload</span>
                    </>
                )}
                <input
                    type='file'
                    accept='image/*'
                    className='sr-only'
                    aria-label={label}
                    onChange={(event) => {
                        const file = event.currentTarget.files?.[0] ?? null;
                        event.currentTarget.value = '';
                        if (file !== null) change(file);
                    }}
                />
            </label>
            {value !== null && (
                <button
                    type='button'
                    onClick={() => change(null)}
                    className='self-start font-label text-label-sm text-light-error hover:underline dark:text-dark-error'
                >
                    Remove image
                </button>
            )}
            {help !== undefined && (
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {help}
                </p>
            )}
        </div>
    );
}

const QUICK_ACTION_LABELS: Readonly<Record<string, string>> = {
    support: 'Contact Support',
    billing: 'Billing Area',
    deploy: 'Deploy Server',
    community: 'Community',
};

const GRAPH_LABELS: Readonly<Record<LiveGraph, string>> = {
    cpu: 'CPU',
    memory: 'Memory',
    network: 'Network in/out',
};

/** The listed keys first, then any known key that is missing from the stored value. */
function orderedKeys(value: unknown, known: readonly string[]): string[] {
    const listed = String(value ?? '')
        .split(',')
        .map((key) => key.trim())
        .filter((key) => key !== '');
    const result = [...listed];
    for (const key of known) if (!result.includes(key)) result.push(key);

    return result;
}

export default function LayoutSection({ provider, theme, onProvider, onTheme, onImage, tab: tabValue }: SectionProps) {
    const tab = tabValue as LayoutTab;
    const shownGraphs = visibleGraphs(String(theme.live_usage_graphs ?? ''));

    return (
        <div className='flex flex-col gap-lg p-lg'>
            {tab === 'shell' && (
                <>
                    <EditorCard title='Panel Shell Style' hint='Where the navigation and power controls live.'>
                        <div
                            id={fieldElementId('shell_style')}
                            role='radiogroup'
                            aria-label='Panel Shell Style'
                            className='grid grid-cols-2 gap-sm'
                        >
                            {(
                                [
                                    ['sidebar', 'Sidebar (Default)'],
                                    ['topbar', 'Top Navbar'],
                                    ['rail', 'Floating Rail'],
                                    ['dock', 'Bottom Dock'],
                                ] as const
                            ).map(([value, label]) => {
                                const active = String(theme.shell_style ?? 'sidebar') === value;
                                const accent = active
                                    ? 'bg-light-primary/40 dark:bg-dark-primary/40'
                                    : 'bg-light-on-surface-variant/30 dark:bg-dark-on-surface-variant/30';
                                const frame =
                                    'flex h-12 w-full gap-xs rounded-sm border border-light-outline bg-light-surface p-xs dark:border-dark-outline dark:bg-dark-surface';
                                const body =
                                    'flex-1 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high';

                                return (
                                    <button
                                        key={value}
                                        type='button'
                                        role='radio'
                                        aria-checked={active}
                                        onClick={() => onTheme({ shell_style: value })}
                                        className={cn(
                                            'flex flex-col gap-sm rounded-md border p-sm text-left transition-colors',
                                            active
                                                ? 'border-light-primary bg-light-primary/10 dark:border-dark-primary dark:bg-dark-primary/10'
                                                : 'border-light-outline bg-light-surface-container hover:border-light-on-surface-variant/40 dark:border-dark-outline dark:bg-dark-surface-container'
                                        )}
                                    >
                                        {value === 'sidebar' && (
                                            <div className={frame} aria-hidden>
                                                <div className={cn('w-3 rounded-sm', accent)} />
                                                <div className={body} />
                                            </div>
                                        )}
                                        {value === 'topbar' && (
                                            <div className={cn(frame, 'flex-col')} aria-hidden>
                                                <div className={cn('h-2.5 rounded-sm', accent)} />
                                                <div className={body} />
                                            </div>
                                        )}
                                        {value === 'rail' && (
                                            <div className={frame} aria-hidden>
                                                <div className={cn('my-xs w-3 rounded-full', accent)} />
                                                <div className={body} />
                                            </div>
                                        )}
                                        {value === 'dock' && (
                                            <div className={cn(frame, 'flex-col justify-end')} aria-hidden>
                                                <div className={body} />
                                                <div className={cn('mx-sm h-2.5 rounded-full', accent)} />
                                            </div>
                                        )}
                                        <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                                            {label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </EditorCard>

                    <EditorCard title='Server Card Grid'>
                        <div
                            id={fieldElementId('dashboard_grid')}
                            role='radiogroup'
                            aria-label='Server Card Grid'
                            className='grid grid-cols-3 gap-sm'
                        >
                            {(
                                [
                                    ['stacked', 'Stacked'],
                                    ['two', '2 Columns'],
                                    ['three', '3 Columns'],
                                ] as const
                            ).map(([value, label]) => {
                                const active = String(theme.dashboard_grid ?? 'two') === value;
                                const accent = active
                                    ? 'bg-light-primary/40 dark:bg-dark-primary/40'
                                    : 'bg-light-on-surface-variant/30 dark:bg-dark-on-surface-variant/30';

                                return (
                                    <button
                                        key={value}
                                        type='button'
                                        role='radio'
                                        aria-checked={active}
                                        onClick={() => onTheme({ dashboard_grid: value })}
                                        className={cn(
                                            'flex flex-col gap-xs rounded-md border p-sm text-center transition-colors',
                                            active
                                                ? 'border-light-primary bg-light-primary/10 dark:border-dark-primary dark:bg-dark-primary/10'
                                                : 'border-light-outline bg-light-surface-container hover:border-light-on-surface-variant/40 dark:border-dark-outline dark:bg-dark-surface-container'
                                        )}
                                    >
                                        {value === 'stacked' ? (
                                            <div
                                                className='flex h-8 w-full flex-col gap-xs rounded-sm border border-light-outline bg-light-surface p-xs dark:border-dark-outline dark:bg-dark-surface'
                                                aria-hidden
                                            >
                                                <div className={cn('h-2 rounded-sm', accent)} />
                                                <div className={cn('h-2 rounded-sm', accent)} />
                                            </div>
                                        ) : (
                                            <div
                                                className={cn(
                                                    'grid h-8 w-full gap-xs rounded-sm border border-light-outline bg-light-surface p-xs dark:border-dark-outline dark:bg-dark-surface',
                                                    value === 'two' ? 'grid-cols-2' : 'grid-cols-3'
                                                )}
                                                aria-hidden
                                            >
                                                {Array.from({ length: value === 'two' ? 2 : 3 }, (_, index) => (
                                                    <div key={index} className={cn('rounded-sm', accent)} />
                                                ))}
                                            </div>
                                        )}
                                        <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                                            {label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        <SelectSetting
                            fieldKey='server_card'
                            label='Server card style'
                            value={String(theme.server_card ?? 'default')}
                            onChange={(value) => onTheme({ server_card: value })}
                            options={selectOptions(['default', 'compact', 'minimal', 'detailed'])}
                        />
                    </EditorCard>

                    <EditorCard title='Quick Actions Order (/)' hint='Drag to reorder'>
                        <div id={fieldElementId('quick_actions_order')}>
                            <ReorderList
                                ariaLabel='Quick actions order'
                                entries={orderedKeys(theme.quick_actions_order, Object.keys(QUICK_ACTION_LABELS)).map(
                                    (key, index) => ({
                                        id: key,
                                        label: QUICK_ACTION_LABELS[key] ?? key,
                                        trailing: `#${index + 1}`,
                                    })
                                )}
                                onChange={(ids) => onTheme({ quick_actions_order: ids.join(',') })}
                            />
                        </div>
                    </EditorCard>

                    <EditorCard title='Stat Tiles & Power Bar'>
                        <ToggleSetting
                            fieldKey='stat_tiles'
                            label='5-Tile Stat Row (IP, CPU, RAM, Disk, Net)'
                            help='Show the five stat tiles on the server pages.'
                            checked={theme.stat_tiles !== false}
                            onChange={(value) => onTheme({ stat_tiles: value })}
                        />
                        <SelectSetting
                            fieldKey='stat_card'
                            label='Stat card style'
                            value={String(theme.stat_card ?? 'default')}
                            onChange={(value) => onTheme({ stat_card: value })}
                            options={selectOptions(['default', 'centered', 'minimal', 'gradient', 'split'])}
                        />
                        <SelectSetting
                            fieldKey='power_dock'
                            label='Power actions (Start / Restart / Stop / Kill)'
                            value={String(theme.power_dock ?? 'sidebar')}
                            onChange={(value) => onTheme({ power_dock: value })}
                            options={selectOptions(['sidebar', 'dock', 'dock_labels', 'topbar'])}
                        />
                        <SelectSetting
                            fieldKey='sidebar_item_style'
                            label='Sidebar item style'
                            value={String(theme.sidebar_item_style ?? 'default')}
                            onChange={(value) => onTheme({ sidebar_item_style: value })}
                            options={selectOptions([
                                'default',
                                'solid',
                                'gradient',
                                'gradient_no_border',
                                'normal_pills',
                            ])}
                        />
                    </EditorCard>

                    <EditorCard title='Login & Auth Page'>
                        <SelectSetting
                            fieldKey='login_page'
                            label='Login page layout'
                            value={String(theme.login_page ?? 'split_left')}
                            onChange={(value) => onTheme({ login_page: value })}
                            options={selectOptions(['centered', 'minimal', 'split_left', 'split_card'])}
                        />
                        <SelectSetting
                            fieldKey='login_panel_bg_type'
                            label='Login panel background'
                            value={String(theme.login_panel_bg_type ?? 'image')}
                            onChange={(value) => onTheme({ login_panel_bg_type: value })}
                            options={selectOptions(['image', 'gradient'])}
                        />
                        <ImageSetting
                            fieldKey='login_panel_bg_image'
                            label='Login panel image'
                            help='One picture for the whole panel. Without it the Login Art Gallery below is shown.'
                            value={typeof theme.login_panel_bg_image === 'string' ? theme.login_panel_bg_image : null}
                            onImage={onImage}
                        />
                    </EditorCard>

                    <LoginGalleryPanel
                        background={String(theme.login_panel_bg_type ?? 'image')}
                        singleImage={typeof theme.login_panel_bg_image === 'string' ? theme.login_panel_bg_image : null}
                    />
                </>
            )}

            {tab === 'console' && (
                <>
                    <div className='flex flex-col gap-sm'>
                        <span className='font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                            Live Usage Card Position
                        </span>
                        <div
                            id={fieldElementId('live_usage_position')}
                            role='radiogroup'
                            aria-label='Live Usage Card Position'
                            className='grid grid-cols-2 gap-sm'
                        >
                            {(
                                [
                                    ['right', 'Right (Default)'],
                                    ['below', 'Below Console'],
                                    ['above', 'Above Console'],
                                    ['terminal', 'Terminal Only'],
                                ] as const
                            ).map(([value, label]) => {
                                const active = String(theme.live_usage_position ?? 'right') === value;
                                const tile =
                                    'rounded-sm bg-light-on-surface-variant/30 dark:bg-dark-on-surface-variant/30';
                                const accent = 'rounded-sm bg-light-primary/40 dark:bg-dark-primary/40';
                                const frame =
                                    'flex h-12 w-full gap-xs rounded-sm border border-light-outline bg-light-surface p-xs dark:border-dark-outline dark:bg-dark-surface';
                                const term = 'rounded-sm border border-dark-outline bg-terminal';

                                return (
                                    <button
                                        key={value}
                                        type='button'
                                        role='radio'
                                        aria-checked={active}
                                        onClick={() => onTheme({ live_usage_position: value })}
                                        className={cn(
                                            'flex flex-col gap-sm rounded-md border p-sm text-left transition-colors',
                                            active
                                                ? 'border-light-primary bg-light-primary/10 dark:border-dark-primary dark:bg-dark-primary/10'
                                                : 'border-light-outline bg-light-surface-container hover:border-light-on-surface-variant/40 dark:border-dark-outline dark:bg-dark-surface-container'
                                        )}
                                    >
                                        {value === 'right' && (
                                            <div className={cn(frame, 'flex-col')} aria-hidden>
                                                <div className='grid h-1.5 grid-cols-5 gap-xs'>
                                                    {Array.from({ length: 5 }, (_, index) => (
                                                        <div key={index} className={tile} />
                                                    ))}
                                                </div>
                                                <div className='flex flex-1 gap-xs'>
                                                    <div className={cn('flex-1', term)} />
                                                    <div className={cn('w-6', accent)} />
                                                </div>
                                            </div>
                                        )}
                                        {value === 'below' && (
                                            <div className={cn(frame, 'flex-col')} aria-hidden>
                                                <div className={cn('flex-1', term)} />
                                                <div className='grid h-3 grid-cols-2 gap-xs'>
                                                    <div className={tile} />
                                                    <div className={tile} />
                                                </div>
                                            </div>
                                        )}
                                        {value === 'above' && (
                                            <div className={cn(frame, 'flex-col')} aria-hidden>
                                                <div className='grid h-3 grid-cols-2 gap-xs'>
                                                    <div className={tile} />
                                                    <div className={tile} />
                                                </div>
                                                <div className={cn('flex-1', term)} />
                                            </div>
                                        )}
                                        {value === 'terminal' && (
                                            <div className={frame} aria-hidden>
                                                <div className={cn('flex-1', term)} />
                                            </div>
                                        )}
                                        <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                                            {label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <EditorCard title='Live Usage Graphs' hint='Drag to reorder; switch off the ones you do not want'>
                        <div id={fieldElementId('live_usage_graphs')}>
                            <ReorderList
                                ariaLabel='Live usage graphs'
                                entries={[
                                    ...shownGraphs,
                                    ...LIVE_GRAPHS.filter((graph) => !shownGraphs.includes(graph)),
                                ].map((graph) => ({
                                    id: graph,
                                    label: GRAPH_LABELS[graph],
                                    checked: shownGraphs.includes(graph),
                                }))}
                                onToggle={(id, shown) =>
                                    onTheme({
                                        live_usage_graphs: graphsSetting(
                                            shown ? [...shownGraphs, id] : shownGraphs.filter((graph) => graph !== id)
                                        ),
                                    })
                                }
                                onChange={(ids) =>
                                    onTheme({
                                        live_usage_graphs: graphsSetting(
                                            ids.filter((id) => shownGraphs.some((graph) => graph === id))
                                        ),
                                    })
                                }
                            />
                        </div>
                    </EditorCard>

                    <EditorCard title='Stat Tiles & Power Bar'>
                        <ToggleSetting
                            fieldKey='stat_tiles'
                            label='5-Tile Stat Row (IP, CPU, RAM, Disk, Net)'
                            checked={theme.stat_tiles !== false}
                            onChange={(value) => onTheme({ stat_tiles: value })}
                        />
                        <SelectSetting
                            fieldKey='stat_card'
                            label='Stat card style'
                            value={String(theme.stat_card ?? 'default')}
                            onChange={(value) => onTheme({ stat_card: value })}
                            options={selectOptions(['default', 'centered', 'minimal', 'gradient', 'split'])}
                        />
                        <SelectSetting
                            fieldKey='power_dock'
                            label='Power Actions (Start / Restart / Stop / Kill)'
                            value={String(theme.power_dock ?? 'sidebar')}
                            onChange={(value) => onTheme({ power_dock: value })}
                            options={selectOptions(['sidebar', 'dock', 'dock_labels', 'topbar'])}
                        />
                        <SelectSetting
                            fieldKey='sidebar_item_style'
                            label='Sidebar item style'
                            value={String(theme.sidebar_item_style ?? 'default')}
                            onChange={(value) => onTheme({ sidebar_item_style: value })}
                            options={selectOptions([
                                'default',
                                'solid',
                                'gradient',
                                'gradient_no_border',
                                'normal_pills',
                            ])}
                        />
                        <SliderSetting
                            fieldKey='console_font_size'
                            label='Console Font Size'
                            value={Number(theme.console_font_size ?? 13)}
                            min={11}
                            max={16}
                            unit='px'
                            onChange={(value) => onTheme({ console_font_size: value })}
                        />
                    </EditorCard>

                    <EditorCard
                        title='Side console'
                        hint='The slide-over terminal that follows you across server pages.'
                    >
                        <ToggleSetting
                            fieldKey='side_console_enabled'
                            label='Enable side console'
                            checked={provider.side_console_enabled === true}
                            onChange={(value) => onProvider('side_console_enabled', value)}
                        />
                        <TextSetting
                            fieldKey='side_console_label'
                            label='Side console label'
                            value={String(provider.side_console_label ?? '')}
                            onChange={(value) => onProvider('side_console_label', value)}
                        />
                        <SelectSetting
                            fieldKey='side_console_position'
                            label='Side console position'
                            value={String(provider.side_console_position ?? 'right')}
                            onChange={(value) => onProvider('side_console_position', value)}
                            options={[
                                { value: 'right', label: 'Right' },
                                { value: 'left', label: 'Left' },
                            ]}
                        />
                        <SliderSetting
                            fieldKey='side_console_width'
                            label='Side console width'
                            value={Number(provider.side_console_width ?? 420)}
                            min={280}
                            max={720}
                            step={10}
                            unit='px'
                            onChange={(value) => onProvider('side_console_width', String(value))}
                        />
                        <ToggleSetting
                            fieldKey='side_console_default_open'
                            label='Open by default'
                            checked={provider.side_console_default_open === true}
                            onChange={(value) => onProvider('side_console_default_open', value)}
                        />
                        <ToggleSetting
                            fieldKey='side_console_hide_on_console'
                            label='Hide on the console page'
                            checked={provider.side_console_hide_on_console === true}
                            onChange={(value) => onProvider('side_console_hide_on_console', value)}
                        />
                    </EditorCard>
                </>
            )}

            {tab === 'backgrounds' && (
                <>
                    <EditorCard title='Auth Pages Background'>
                        <ImageSetting
                            fieldKey='auth_background_image'
                            label='Auth pages background'
                            value={typeof theme.auth_background_image === 'string' ? theme.auth_background_image : null}
                            onImage={onImage}
                        />
                        <SliderSetting
                            fieldKey='auth_overlay_darkness'
                            label='Overlay Darkness'
                            value={Number(theme.auth_overlay_darkness ?? 55)}
                            min={0}
                            max={90}
                            unit='%'
                            onChange={(value) => onTheme({ auth_overlay_darkness: value })}
                        />
                    </EditorCard>

                    <EditorCard title='Home Page Background (/)'>
                        <ImageSetting
                            fieldKey='home_background_image'
                            label='Home page background'
                            value={typeof theme.home_background_image === 'string' ? theme.home_background_image : null}
                            onImage={onImage}
                        />
                        <SliderSetting
                            fieldKey='home_overlay_darkness'
                            label='Overlay Darkness'
                            value={Number(theme.home_overlay_darkness ?? 35)}
                            min={0}
                            max={90}
                            unit='%'
                            onChange={(value) => onTheme({ home_overlay_darkness: value })}
                        />
                    </EditorCard>

                    <EditorCard title='Server Page Background'>
                        <Segmented
                            fieldKey='server_page_background'
                            label='Server Page Background'
                            value={String(theme.server_page_background ?? 'solid')}
                            onChange={(value) => onTheme({ server_page_background: value })}
                            options={[
                                { value: 'solid', label: 'Solid Surface' },
                                { value: 'egg', label: 'Egg Banner Image' },
                            ]}
                        />
                    </EditorCard>

                    <EditorCard title='Login panel colours'>
                        <TextSetting
                            fieldKey='login_panel_gradient_start'
                            label='Gradient start'
                            value={String(theme.login_panel_gradient_start ?? '')}
                            onChange={(value) => onTheme({ login_panel_gradient_start: value })}
                        />
                        <TextSetting
                            fieldKey='login_panel_gradient_end'
                            label='Gradient end'
                            value={String(theme.login_panel_gradient_end ?? '')}
                            onChange={(value) => onTheme({ login_panel_gradient_end: value })}
                        />
                    </EditorCard>
                </>
            )}
        </div>
    );
}
