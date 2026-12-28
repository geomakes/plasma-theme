import type { ThemeSettings } from '../theme-types';

export type FontId = ThemeSettings['font_family'];

export interface FontOption {
    /** The `font_family` setting value, written to `<html data-plasma-font>`. */
    readonly id: FontId;
    readonly label: string;
    /** The CSS family stack `src/styles/fonts.css` assigns to `--font-sans` for this option. */
    readonly stack: string;
}

const sans = 'ui-sans-serif, system-ui, sans-serif';

/**
 * The 14 UI families of the manifest (every one is mapped, the default included).
 * Each stack names the bundled face first, then the family as installed locally, then the system UI.
 */
export const FONT_OPTIONS: readonly FontOption[] = [
    { id: 'onest', label: 'Onest', stack: `'Onest Variable', 'Onest', ${sans}` },
    { id: 'inter', label: 'Inter', stack: `'Inter Variable', 'Inter', ${sans}` },
    { id: 'roboto', label: 'Roboto', stack: `'Roboto Variable', 'Roboto', ${sans}` },
    { id: 'open-sans', label: 'Open Sans', stack: `'Open Sans Variable', 'Open Sans', ${sans}` },
    { id: 'lato', label: 'Lato', stack: `'Lato', ${sans}` },
    { id: 'montserrat', label: 'Montserrat', stack: `'Montserrat Variable', 'Montserrat', ${sans}` },
    { id: 'poppins', label: 'Poppins', stack: `'Poppins', ${sans}` },
    { id: 'source-sans', label: 'Source Sans', stack: `'Source Sans 3 Variable', 'Source Sans 3', ${sans}` },
    { id: 'nunito', label: 'Nunito', stack: `'Nunito Variable', 'Nunito', ${sans}` },
    { id: 'raleway', label: 'Raleway', stack: `'Raleway Variable', 'Raleway', ${sans}` },
    { id: 'ubuntu', label: 'Ubuntu', stack: `'Ubuntu', ${sans}` },
    { id: 'dm-sans', label: 'DM Sans', stack: `'DM Sans Variable', 'DM Sans', ${sans}` },
    {
        id: 'plus-jakarta-sans',
        label: 'Plus Jakarta Sans',
        stack: `'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', ${sans}`,
    },
    { id: 'geist', label: 'Geist', stack: `'Geist Variable', 'Geist', ${sans}` },
];

export const DEFAULT_FONT_ID: FontId = 'plus-jakarta-sans';
