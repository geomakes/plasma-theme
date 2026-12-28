/*
 * The Stitch login's utility recipes, shared by the auth screens that are not the marquee (checkpoint,
 * forgot, reset, inline registration). The marquee's own classes live next to its markup. Below `lg`
 * the controls grow to the 44px touch target; from `lg` up they take the Stitch heights (h-10, h-9).
 */

export const authInputClass = [
    'h-11 lg:h-10 w-full px-md rounded-sm',
    'bg-light-surface-container dark:bg-dark-surface-container',
    'border border-light-outline dark:border-dark-outline',
    'text-light-on-surface dark:text-dark-on-surface',
    'placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant',
    'font-body text-body-md',
    'focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary',
    'aria-[invalid=true]:border-light-error dark:aria-[invalid=true]:border-dark-error',
    'aria-[invalid=true]:ring-light-error dark:aria-[invalid=true]:ring-dark-error',
    'disabled:cursor-not-allowed disabled:opacity-60',
].join(' ');

export const authPrimaryButtonClass = [
    'w-full inline-flex items-center justify-center gap-sm h-11 lg:h-10 px-xl rounded-sm',
    'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary',
    'font-label text-label-lg',
    'transition-transform duration-state-change ease-state-change',
    'hover:opacity-90 active:scale-[0.97]',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
    'disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100',
].join(' ');

export const authSecondaryButtonClass = [
    'w-full inline-flex items-center justify-center gap-sm h-11 lg:h-10 px-xl rounded-sm',
    'bg-light-surface-container dark:bg-dark-surface-container',
    'border border-light-outline dark:border-dark-outline',
    'text-light-on-surface dark:text-dark-on-surface',
    'hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high',
    'font-label text-label-md',
    'transition-transform duration-state-change ease-state-change',
    'active:scale-[0.97]',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
    'disabled:cursor-not-allowed disabled:opacity-60',
].join(' ');

export const authInlineLinkClass = [
    'inline-flex items-center min-h-11 lg:min-h-0 rounded-sm',
    'font-label text-label-sm text-light-primary dark:text-dark-primary-text',
    'hover:underline underline-offset-4',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
].join(' ');

export const authTextButtonClass = [
    'inline-flex items-center justify-center min-h-11 px-sm rounded-sm',
    'font-label text-label-md text-light-primary dark:text-dark-primary-text',
    'hover:underline underline-offset-4',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
].join(' ');

/** The 44px hit area a compact desktop icon control grows to below `lg`. */
export const authIconButtonClass = [
    'inline-flex items-center justify-center w-11 h-11 lg:w-9 lg:h-9 rounded-sm',
    'bg-light-surface-container dark:bg-dark-surface-container',
    'border border-light-outline dark:border-dark-outline',
    'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    'hover:text-light-on-surface dark:hover:text-dark-on-surface',
    'hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high',
    'transition-colors duration-state-change ease-state-change',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
].join(' ');
