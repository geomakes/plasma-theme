import type { SymbolName } from '../icons';
import type { FileKind } from './fileBrowser';

/** The Stitch button recipes shared by the files views, built from the same Tailwind tokens as the screen. */

export const PRIMARY_BUTTON =
    'inline-flex h-9 shrink-0 items-center justify-center gap-xs rounded-sm bg-light-primary dark:bg-dark-primary px-md font-label text-label-md text-light-on-primary dark:text-dark-on-primary transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';

export const QUIET_BUTTON =
    'inline-flex h-9 shrink-0 items-center justify-center gap-xs rounded-sm border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-md font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface disabled:cursor-not-allowed disabled:opacity-50';

export const ICON_BUTTON =
    'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface disabled:cursor-not-allowed disabled:opacity-50';

export const DANGER_BUTTON =
    'inline-flex h-9 shrink-0 items-center justify-center gap-xs rounded-sm border border-light-error/40 dark:border-dark-error/40 px-md font-label text-label-md text-light-error dark:text-dark-primary-text transition-colors duration-state-change ease-state-change hover:bg-light-error/10 dark:hover:bg-dark-error/10 disabled:cursor-not-allowed disabled:opacity-50';

export const CARD =
    'rounded-lg border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container';

export const CHECKBOX =
    'h-4 w-4 shrink-0 cursor-pointer rounded-sm border-light-outline dark:border-dark-outline accent-light-primary dark:accent-dark-primary';

export const ERROR_TEXT = 'font-body text-body-sm text-light-error dark:text-dark-primary-text';

/** Icon and colour per file kind, shared by the list boxes and the grid tiles. */
export const KIND_ICON: Record<FileKind, SymbolName> = {
    directory: 'folder',
    file: 'description',
    archive: 'deployed_code',
    symlink: 'link',
};

export const KIND_COLOR: Record<FileKind, string> = {
    directory: 'text-light-primary dark:text-dark-primary-text',
    file: 'text-light-secondary dark:text-dark-secondary',
    archive: 'text-light-warning dark:text-dark-warning',
    symlink: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
};

export const KIND_TILE: Record<FileKind, string> = {
    directory: 'bg-light-primary/15 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary-text',
    file: 'bg-light-secondary/15 text-light-secondary dark:bg-dark-secondary/15 dark:text-dark-secondary',
    archive: 'bg-light-warning/15 text-light-warning dark:bg-dark-warning/15 dark:text-dark-warning',
    symlink:
        'bg-light-surface-container-high text-light-on-surface-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant',
};
