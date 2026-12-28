/*
 * The Tailwind recipes of the Stitch account screens (Profile, Security, OAuth, API Keys, SSH
 * Keys and the Activity page chrome). They are the class lists of the Stitch HTML, kept together
 * so cards, fields, buttons, pills and empty boxes stay identical across the account views.
 */

export const pageTitleClass = 'font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface';
export const pageDescriptionClass =
    'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-xs';

export const cardClass =
    'rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-xl flex flex-col gap-lg';
export const cardHeaderClass = 'flex items-center gap-md pb-md border-b border-light-outline dark:border-dark-outline';
export const cardHeaderSplitClass =
    'flex items-center justify-between gap-md pb-md border-b border-light-outline dark:border-dark-outline';
export const cardTitleClass = 'font-headline text-title-md text-light-on-surface dark:text-dark-on-surface';
export const cardDescriptionClass =
    'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
export const cardMutedClass =
    'font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums';

export const iconTileClass =
    'w-9 h-9 rounded bg-light-primary/15 dark:bg-dark-primary/15 border border-light-primary/30 dark:border-dark-primary/30 flex items-center justify-center text-light-primary dark:text-dark-primary shrink-0';
export const successIconTileClass =
    'w-9 h-9 rounded bg-light-success/15 dark:bg-dark-success/15 border border-light-success/30 dark:border-dark-success/30 flex items-center justify-center text-light-success dark:text-dark-success shrink-0';

export const subNavClass =
    'flex flex-wrap items-center gap-xs p-xs rounded-sm bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline w-fit';
export const subNavLinkClass =
    'inline-flex items-center gap-sm h-9 px-md rounded-sm font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary';
export const subNavActiveClass =
    'bg-light-primary/15 dark:bg-dark-primary/20 border border-light-primary/35 dark:border-dark-primary/50 text-light-on-surface dark:text-dark-on-surface';
export const subNavIdleClass =
    'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high';

const buttonBase =
    'inline-flex items-center justify-center gap-sm h-10 px-lg rounded-sm font-label text-label-md transition-all duration-state-change ease-state-change active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100';
const buttonTone =
    'inline-flex items-center justify-center gap-sm rounded-sm font-label text-label-md transition-all duration-state-change ease-state-change active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100';

/** Stitch primary action: crimson/dark-primary fill, 40px tall on desktop. */
export const primaryButtonClass = `${buttonBase} bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90`;
/** Stitch destructive action: error-tinted surface and border. */
export const dangerButtonClass = `${buttonBase} bg-light-error/10 dark:bg-dark-error/15 border border-light-error/30 dark:border-dark-error/40 text-light-error dark:text-dark-primary-text hover:bg-light-error/20 dark:hover:bg-dark-error/25`;
/** Neutral outlined action (Cancel, Retry, secondary controls). */
export const quietButtonClass = `${buttonBase} bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high`;
/** Compact row action, e.g. "Link" / "Unlink" next to a provider. */
export const smallPrimaryLinkClass = `${buttonTone} h-9 px-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90`;
export const smallDangerButtonClass = `${buttonTone} h-9 px-md bg-light-error/10 dark:bg-dark-error/15 border border-light-error/30 dark:border-dark-error/40 text-light-error dark:text-dark-primary-text hover:bg-light-error/20 dark:hover:bg-dark-error/25`;
export const smallQuietButtonClass = `${buttonTone} h-9 px-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high`;

export const iconButtonClass =
    'inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:cursor-not-allowed disabled:opacity-50';
export const iconTileButtonClass =
    'inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-sm bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:cursor-not-allowed disabled:opacity-50';

const controlBase =
    'w-full rounded-sm bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary aria-[invalid=true]:border-light-error dark:aria-[invalid=true]:border-dark-error aria-[invalid=true]:ring-light-error dark:aria-[invalid=true]:ring-dark-error disabled:cursor-not-allowed disabled:opacity-60';

/** Stitch text input: 40px tall, `text-body-sm`, crimson focus border and a 1px ring (one 2px line). */
export const inputClass = `h-10 px-md font-body text-body-sm ${controlBase}`;
/** Stitch textarea: mono by default, as in the API key and SSH key forms. */
export const textareaClass = `p-md font-mono text-mono-sm ${controlBase}`;

export const emptyBoxClass =
    'flex flex-col items-center justify-center text-center py-2xl px-lg rounded-sm bg-light-surface/60 dark:bg-dark-surface/60 border border-dashed border-light-outline dark:border-dark-outline gap-sm';
export const emptyBoxIconClass =
    'w-11 h-11 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant';
export const emptyBoxTextClass =
    'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs';

export const pillBase = 'inline-flex items-center gap-xs px-md py-xs rounded-full font-label text-label-sm';
export const pillSuccessClass =
    'bg-light-success/15 dark:bg-dark-success/15 border border-light-success/30 dark:border-dark-success/30 text-light-success dark:text-dark-success';
export const pillNeutralClass =
    'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant';

export const rowClass =
    'rounded-sm bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-md flex flex-col gap-xs';
export const metaRowClass =
    'flex flex-wrap items-center gap-x-md gap-y-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';

export const errorTextClass = 'font-body text-body-sm text-light-error dark:text-dark-error';
export const labelClass = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface';
export const hintTextClass = 'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
