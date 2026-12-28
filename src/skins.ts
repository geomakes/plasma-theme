import { skin, type PrimitiveState, type ThemeSkins } from '@pterodactyl/sdk/theme';
import { PageFooter } from './shell/PageFooter';

/*
 * Plasma's Stitch skin layer (deep obsidian & crimson). Classic stays underneath as the
 * base recipe; each skin here replaces the parts a Stitch surface needs: 8px controls, 20px cards,
 * crimson primary actions and tonal status fills, all reading the semantic palette of tokens.css.
 */

type ButtonState = PrimitiveState<'Button'>;
type AlertTone = PrimitiveState<'Alert'>['type'];

/* ---- Actions --------------------------------------------------------------------------------- */

const buttonSizes: Record<ButtonState['size'], string> = {
    xsmall: 'h-8 px-2.5 text-xs font-medium leading-4',
    small: 'h-10 px-lg text-[13px] font-medium leading-[18px]',
    large: 'h-11 px-xl text-[13px] font-medium leading-[18px]',
    xlarge: 'h-12 w-full px-xl text-sm font-semibold leading-5',
};

const buttonFills: Record<ButtonState['color'], string> = {
    primary: 'bg-primary text-primary-foreground hover:not-disabled:bg-primary/90',
    grey: 'border border-border bg-card text-foreground hover:not-disabled:border-primary/30 hover:not-disabled:bg-secondary',
    green: 'bg-success text-success-foreground hover:not-disabled:bg-success/90',
    red: 'bg-destructive text-destructive-foreground hover:not-disabled:bg-destructive/90',
    orange: 'bg-caution text-caution-foreground hover:not-disabled:bg-caution/90',
};

/*
 * Outlined actions: quiet neutral for the default/grey colours (`isSecondary` without a colour is
 * still the neutral secondary action), tonal status pairs for red/green/orange.
 */
const buttonOutlines: Record<ButtonState['color'], string> = {
    primary:
        'border border-border bg-card text-foreground hover:not-disabled:border-primary/30 hover:not-disabled:bg-secondary',
    grey: 'border border-border bg-card text-foreground hover:not-disabled:border-primary/30 hover:not-disabled:bg-secondary',
    green: 'border border-success/40 bg-success/10 text-success hover:not-disabled:bg-success/15',
    red: 'border border-destructive/40 bg-destructive/10 text-destructive hover:not-disabled:border-destructive/60 hover:not-disabled:bg-destructive/15',
    orange: 'border border-warning/40 bg-warning/10 text-warning hover:not-disabled:bg-warning/15',
};

/** `spinner` and `label` keep classic's recipes: the loading label stays hidden under the spinner. */
const button = skin('Button', {
    root: ({ color, size, secondary }) =>
        [
            'plasma-pressable relative inline-flex shrink-0 items-center justify-center gap-2 rounded-sm font-label whitespace-nowrap transition-all duration-state-change ease-state-change disabled:pointer-events-none disabled:opacity-50',
            buttonSizes[size],
            secondary ? buttonOutlines[color] : buttonFills[color],
        ].join(' '),
});

/** A "New …" button: the standard action one step shorter, as on the Stitch admin toolbars. */
const newButton = skin('NewButton', {
    root: 'h-9 gap-xs px-lg',
    content: 'inline-flex items-center gap-2',
    icon: 'h-4 w-4',
});

/* ---- Surfaces -------------------------------------------------------------------------------- */

const card = skin('Card', {
    root: {
        base: 'relative rounded-lg border border-border bg-card text-card-foreground shadow-none',
        variants: { titled: { false: 'p-lg' } },
    },
    header: 'flex items-center justify-between gap-md border-b border-border bg-transparent px-lg py-md',
    title: 'flex min-w-0 items-center font-headline text-base font-semibold leading-[22px] tracking-[-0.01em] text-foreground',
    icon: 'mr-2 h-4 w-4 shrink-0 text-muted-foreground',
    actions: 'flex shrink-0 items-center gap-2',
    body: 'p-lg',
});

const label = skin('Label', {
    root: {
        base: 'mb-1.5 block font-label text-[13px] font-medium leading-[18px] text-foreground',
        variants: { light: { true: 'font-normal text-muted-foreground' } },
    },
});

/* ---- Form controls --------------------------------------------------------------------------- */

const controlBase = [
    'w-full min-w-0 appearance-none rounded-sm border border-border bg-background text-[13px] leading-5 text-foreground shadow-none',
    'transition-[border-color,box-shadow,background-color,color] duration-state-change ease-state-change',
    'placeholder:text-muted-foreground hover:border-input-border',
    'focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary',
    'disabled:cursor-not-allowed disabled:opacity-60 read-only:cursor-text read-only:bg-muted/40',
].join(' ');

const controlError =
    'border-destructive text-foreground hover:border-destructive focus:border-destructive focus:ring-destructive';

const input = skin('Input', {
    root: ({ error }) => [controlBase, 'h-10 px-3', error ? controlError : ''].join(' '),
});

const textArea = skin('TextArea', {
    root: ({ error }) => [controlBase, 'min-h-24 resize-y px-3 py-2.5', error ? controlError : ''].join(' '),
});

const numberInput = skin('NumberInput', {
    root: 'relative w-full',
    input: ({ error }) => [controlBase, 'h-10 px-3', error ? controlError : ''].join(' '),
});

const fileInput = skin('FileInput', {
    root: [
        'block w-full min-w-0 cursor-pointer rounded-sm border border-border bg-background p-1 text-[13px] leading-5 text-foreground',
        'transition-colors duration-state-change ease-state-change hover:border-input-border',
        'file:mr-3 file:cursor-pointer file:rounded-sm file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:font-label file:text-xs file:font-medium file:text-foreground',
        'hover:file:bg-muted focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60',
    ].join(' '),
});

const select = skin('Select', {
    root: ({ error }) =>
        [
            'relative flex w-full items-center rounded-sm border border-border bg-background text-[13px] leading-5 text-foreground transition-colors duration-state-change ease-state-change',
            'hover:border-input-border focus-within:border-primary focus-within:ring-1 focus-within:ring-primary',
            'data-popup-open:border-primary data-disabled:cursor-default data-disabled:opacity-60',
            error ? 'border-destructive focus-within:border-destructive focus-within:ring-destructive' : '',
        ].join(' '),
    input: {
        base: [
            'w-full min-w-0 appearance-none border-0 bg-transparent py-2.5 pr-10 pl-3 text-[13px] leading-[18px] text-foreground outline-hidden',
            'placeholder:text-muted-foreground focus:ring-0 focus:outline-hidden disabled:cursor-default',
        ].join(' '),
        compoundVariants: [
            { multiple: true, selected: true, class: 'pl-0' },
            { richLabel: true, class: 'absolute inset-0 h-full' },
            { richLabel: true, searching: false, class: 'text-transparent' },
        ],
    },
    trigger:
        'absolute right-0 top-0 flex h-full w-10 items-center justify-center border-0 bg-transparent p-0 text-muted-foreground [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0',
    positioner: 'z-99999 min-w-(--anchor-width) outline-none',
    popup: [
        'w-(--anchor-width) max-w-(--available-width) max-h-[min(18rem,var(--available-height))]',
        'rounded-md border border-border bg-popover py-1.5 text-[13px] leading-5 text-popover-foreground shadow-lg',
    ].join(' '),
    list: 'max-h-72 overflow-y-auto overscroll-contain outline-none',
    item: 'flex cursor-pointer items-center justify-between rounded-sm px-3 py-2 outline-hidden select-none data-highlighted:bg-secondary data-highlighted:text-foreground data-selected:text-light-primary-text data-disabled:cursor-default data-disabled:opacity-50 dark:data-selected:text-dark-primary-text',
    itemLabel: 'min-w-0',
    indicator: 'text-light-primary-text dark:text-dark-primary-text',
    empty: 'px-3 py-2 text-[13px] text-muted-foreground empty:p-0',
    group: '',
    groupLabel: 'px-3 pt-2 pb-1 font-label text-xs uppercase tracking-wider text-muted-foreground empty:hidden',
    summary: 'pointer-events-none whitespace-nowrap px-3 py-2.5 text-[13px] text-foreground',
    preview: {
        base: 'pointer-events-none flex min-w-0 flex-1 items-center px-3 py-2.5 pr-10 text-[13px]',
        variants: { searching: { true: 'invisible' } },
    },
});

const checkbox = skin('Checkbox', {
    root: [
        'flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-sm border border-input-border bg-background text-primary-foreground',
        'transition-colors duration-state-change ease-state-change hover:border-primary/70',
        'data-checked:border-primary data-checked:bg-primary data-indeterminate:border-primary data-indeterminate:bg-primary',
        'data-disabled:cursor-default data-disabled:opacity-60 [&_svg]:size-3.5',
    ].join(' '),
    indicator: '',
});

const switchSkin = skin('Switch', {
    root: { base: 'flex gap-3', variants: { described: { true: 'items-start', false: 'items-center' } } },
    control: [
        'group relative inline-block h-6 w-11 shrink-0 cursor-pointer rounded-full border border-border bg-secondary p-0 select-none',
        'transition-colors duration-150 hover:border-primary/60 data-checked:border-primary data-checked:bg-primary',
        'data-disabled:cursor-default data-disabled:opacity-60',
    ].join(' '),
    thumb: [
        'absolute left-0.5 top-1/2 block size-[18px] -translate-y-1/2 rounded-full bg-foreground shadow-sm',
        'transition-[left,background-color] duration-150 ease-out',
        'group-data-checked:left-[calc(100%-1.25rem)] group-data-checked:bg-primary-foreground',
    ].join(' '),
    text: 'min-w-0 flex-1',
    label: 'cursor-pointer mb-0',
    description: 'mt-1 text-[13px] leading-5 text-muted-foreground',
});

/* ---- Feedback -------------------------------------------------------------------------------- */

const alertTones: Record<AlertTone, { root: string; icon: string }> = {
    success: { root: 'border-success/30 bg-success/10', icon: 'text-success' },
    // Accent is the brand red now; a neutral surface keeps "info" distinct from danger.
    info: { root: 'border-border bg-secondary/60', icon: 'text-muted-foreground' },
    warning: { root: 'border-warning/30 bg-warning/10', icon: 'text-warning' },
    danger: { root: 'border-destructive/35 bg-destructive/10', icon: 'text-destructive' },
};

const alert = skin('Alert', {
    root: ({ type }) =>
        [
            'flex items-start gap-3 rounded-sm border px-4 py-3 text-[13px] leading-5 text-foreground shadow-none',
            alertTones[type].root,
        ].join(' '),
    icon: ({ type }) => `mt-0.5 h-5 w-5 shrink-0 ${alertTones[type].icon}`,
    body: 'min-w-0 flex-1 text-[13px] leading-5',
    title: 'mb-0.5 font-label text-[13px] font-medium leading-[18px] text-foreground',
    content: 'text-[13px] leading-5 text-foreground/85',
});

const badge = skin('Badge', {
    root: {
        base: 'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-label text-xs font-medium leading-none',
        variants: {
            size: { sm: 'px-2 py-0.5', md: 'px-2.5 py-1' },
            variant: { solid: 'border-transparent', soft: '' },
        },
        compoundVariants: [
            { variant: 'solid', tone: 'neutral', class: 'bg-secondary text-foreground' },
            { variant: 'solid', tone: 'success', class: 'bg-success text-success-foreground' },
            { variant: 'solid', tone: 'warning', class: 'bg-warning text-warning-foreground' },
            { variant: 'solid', tone: 'danger', class: 'bg-destructive text-destructive-foreground' },
            { variant: 'solid', tone: 'info', class: 'bg-primary text-primary-foreground' },
            { variant: 'solid', tone: 'accent', class: 'bg-accent text-accent-foreground' },
            { variant: 'soft', tone: 'neutral', class: 'border-border bg-secondary/60 text-muted-foreground' },
            { variant: 'soft', tone: 'success', class: 'border-success/30 bg-success/10 text-success' },
            { variant: 'soft', tone: 'warning', class: 'border-warning/30 bg-warning/10 text-warning' },
            { variant: 'soft', tone: 'danger', class: 'border-destructive/30 bg-destructive/10 text-destructive' },
            {
                variant: 'soft',
                tone: 'info',
                class: 'border-primary/30 bg-primary/10 text-light-primary-text dark:text-dark-primary-text',
            },
            { variant: 'soft', tone: 'accent', class: 'border-accent/30 bg-accent/10 text-accent' },
        ],
    },
});

const empty = skin('Empty', {
    root: {
        base: 'flex min-w-0 flex-1 flex-col items-center justify-center gap-4 rounded-sm p-6 text-center text-balance md:p-10',
        variants: { size: { compact: 'gap-3 py-8 md:py-8' } },
    },
    header: 'flex max-w-sm flex-col items-center gap-2 text-center',
    media: {
        base: 'mb-1 flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0',
        variants: {
            variant: {
                default: 'bg-transparent',
                icon: "flex size-10 shrink-0 items-center justify-center rounded-sm bg-secondary text-muted-foreground [&_svg:not([class*='size-'])]:size-5",
            },
        },
    },
    title: 'font-headline text-base font-semibold leading-[22px] tracking-[-0.01em] text-foreground',
    description:
        'text-[13px] leading-5 text-muted-foreground [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-accent',
    content: 'flex w-full max-w-sm min-w-0 flex-col items-center gap-3 text-[13px] text-balance',
});

/* ---- Data ------------------------------------------------------------------------------------ */

const table = skin('Table', {
    root: '@container relative overflow-hidden rounded-lg border border-border bg-card',
    empty: { base: 'flex transition-opacity', variants: { fetching: { true: 'opacity-55' } } },
    scroller: 'overflow-x-auto scrollbar-thin scrollbar-thumb-(--scrollbar-thumb)',
    table: 'w-full border-collapse text-left text-sm',
    head: 'border-b border-border bg-background/40',
    headerRow: '',
    headerCell:
        'h-11 whitespace-nowrap px-4 font-label text-xs font-medium uppercase tracking-wider text-muted-foreground',
    body: { base: 'divide-y divide-border transition-opacity', variants: { fetching: { true: 'opacity-55' } } },
    row: 'transition-colors hover:bg-secondary/40',
    cell: 'px-4 py-3 align-middle text-foreground',
});

const pageHeading = skin('PageHeading', {
    root: 'mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
    text: 'min-w-0',
    title: 'font-headline text-2xl font-semibold leading-8 tracking-[-0.02em] text-foreground',
    description: 'mt-1 text-[13px] leading-5 text-muted-foreground',
    actions: 'shrink-0',
});

const pagination = skin('Pagination', {
    root: 'mt-4 flex flex-wrap justify-center gap-2',
    page: 'h-9 min-w-9 px-3',
});

/* ---- Overlays -------------------------------------------------------------------------------- */

const dialog = skin('Dialog', {
    backdrop: [
        'fixed inset-0 z-40 bg-black/60 transition-opacity duration-150 ease-out',
        'data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:ease-in',
    ].join(' '),
    viewport: 'fixed inset-0 z-50 overflow-y-auto',
    container: 'flex min-h-full items-center justify-center p-4 text-center',
    root: [
        'relative mx-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-border bg-card text-left text-card-foreground shadow-xl',
        'transition duration-150 ease-out data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:ease-in',
    ].join(' '),
    body: 'flex min-h-0 flex-1 overflow-y-auto p-lg pb-0 sm:p-xl sm:pb-0',
    content: 'min-w-0 flex-1',
    header: 'flex items-center',
    heading: 'min-w-0 flex-1',
    title: {
        base: 'pr-10 font-headline text-lg font-semibold leading-6 tracking-[-0.015em] text-foreground',
        variants: { described: { true: 'mb-2', false: 'mb-0' } },
    },
    description: 'mb-4 text-[13px] leading-5 text-muted-foreground',
    spacer: 'invisible h-5',
    footer: 'flex items-center justify-end gap-2 border-t border-border bg-transparent px-lg py-md sm:px-xl sm:py-lg',
    close: 'absolute right-0 top-0 m-4',
    closeButton:
        'group inline-flex h-8 w-8 items-center justify-center rounded-sm border-0 bg-transparent p-0 text-muted-foreground hover:bg-secondary hover:text-foreground',
    closeIcon: 'h-4 w-4 transition-transform duration-150 group-hover:rotate-90',
    icon: {
        base: 'mr-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-sm',
        variants: {
            type: {
                danger: 'bg-destructive/15 text-destructive',
                warning: 'bg-warning/15 text-warning',
                success: 'bg-success/15 text-success',
                info: 'bg-primary/15 text-light-primary-text dark:text-dark-primary-text',
            },
        },
    },
    iconGlyph: 'h-5 w-5',
});

const dropdownMenu = skin('DropdownMenu', {
    trigger: '',
    positioner: 'z-9999 outline-hidden',
    root: [
        'min-w-56 origin-(--transform-origin) rounded-md border border-border bg-popover p-1.5 text-[13px] leading-5 text-popover-foreground shadow-lg outline-hidden',
        'transition duration-100 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0',
    ].join(' '),
});

const dropdownMenuItem = skin('DropdownMenuItem', {
    root: {
        base: [
            'group flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-[13px] text-foreground outline-hidden select-none',
            'transition-colors duration-state-change ease-state-change data-highlighted:bg-secondary data-highlighted:text-foreground',
        ].join(' '),
        variants: {
            described: { true: 'items-start', false: 'items-center' },
            danger: { true: 'text-destructive data-highlighted:bg-destructive/10 data-highlighted:text-destructive' },
            checked: { true: 'bg-secondary/60' },
        },
    },
    icon: {
        base: 'flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors group-data-highlighted:text-foreground',
        variants: {
            described: { true: 'mt-0.5' },
            danger: { true: 'text-destructive group-data-highlighted:text-destructive' },
        },
    },
    glyph: 'h-4 w-4',
    text: 'flex min-w-0 flex-1 flex-col',
    label: 'truncate font-label text-[13px] font-medium leading-5 text-foreground',
    description: {
        base: 'mt-0.5 text-xs leading-4 text-muted-foreground group-data-highlighted:text-muted-foreground',
        variants: { danger: { true: 'group-data-highlighted:text-destructive/80' } },
    },
});

const tooltip = skin('Tooltip', {
    root: 'pointer-events-none z-9999 max-w-[24rem] rounded-sm border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md',
    arrow: {
        base: 'absolute h-3 w-3 bg-popover',
        variants: {
            side: {
                top: 'bottom-[-6px] left-0',
                bottom: 'top-[-6px] left-0',
                right: 'top-0 left-[-6px]',
                left: 'top-0 right-[-6px]',
            },
        },
    },
});

export const skins: ThemeSkins = {
    Alert: alert,
    Badge: badge,
    Button: button,
    Card: card,
    Checkbox: checkbox,
    Dialog: dialog,
    DropdownMenu: dropdownMenu,
    DropdownMenuItem: dropdownMenuItem,
    Empty: empty,
    FileInput: fileInput,
    Input: input,
    Label: label,
    NewButton: newButton,
    NumberInput: numberInput,
    PageFooter,
    PageHeading: pageHeading,
    Pagination: pagination,
    Select: select,
    Switch: switchSkin,
    Table: table,
    TextArea: textArea,
    Tooltip: tooltip,
};
