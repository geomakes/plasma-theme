/*
 * Shared Stitch button classes for the Navigation & Links editor. The list itself is Tailwind
 * utilities on theme tokens; these strings keep the repeated action buttons identical.
 */

export const PRIMARY_BUTTON =
    'inline-flex h-9 shrink-0 items-center justify-center gap-sm rounded-sm bg-light-primary px-lg font-label text-label-md text-light-on-primary transition-opacity hover:opacity-90 disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary';

export const OUTLINE_BUTTON =
    'inline-flex h-9 shrink-0 items-center justify-center gap-sm rounded-sm border border-light-outline bg-light-surface px-md font-label text-label-md text-light-on-surface transition-colors hover:bg-light-surface-container-high disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high';

export const TOOLBAR_BUTTON =
    'inline-flex h-7 shrink-0 items-center gap-xs rounded-sm border border-light-outline bg-light-surface px-sm font-label text-label-sm text-light-on-surface transition-colors hover:border-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-primary';

export const RESET_BUTTON =
    'inline-flex h-9 shrink-0 items-center gap-sm rounded-sm border border-light-outline bg-light-surface px-md font-label text-label-sm text-light-on-surface-variant transition-colors hover:text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface';
