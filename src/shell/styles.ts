/*
 * The Stitch app shell's utility recipes, shared by the sidebar, the top bar and their controls.
 * Every light/dark pair comes from the cached screens; heights follow the design from `lg` up and
 * grow to 44px touch targets inside the mobile drawer.
 */

/** A 36px square icon button on the tonal surface (theme toggle, menu, top bar utilities). */
export const iconButtonClass = [
    'inline-flex shrink-0 items-center justify-center w-9 h-9 rounded-sm text-title-md',
    'bg-light-surface-container dark:bg-dark-surface-container',
    'border border-light-outline dark:border-dark-outline',
    'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    'hover:text-light-on-surface dark:hover:text-dark-on-surface',
    'hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high',
    'transition-colors duration-state-change ease-state-change',
    'active:scale-[0.97]',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
].join(' ');

/** A group caption in a sidebar (`Overview`, `Configuration`, ...). */
export const navGroupLabelClass = [
    'plasma-nav-caption px-md font-label text-label-sm uppercase tracking-wider',
    'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    'dark:opacity-80',
].join(' ');

const navItemBase = [
    'plasma-nav-item group flex items-center gap-md rounded-sm px-md',
    'font-label text-label-md',
    'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    'hover:bg-light-surface-container-high/70 hover:text-light-on-surface dark:hover:bg-dark-surface-container-high/70 dark:hover:text-dark-on-surface',
    'transition-colors duration-state-change ease-state-change',
    'data-[status=active]:border data-[status=active]:border-light-primary/35 data-[status=active]:bg-light-primary/15',
    'data-[status=active]:text-label-lg data-[status=active]:text-light-on-surface',
    'dark:data-[status=active]:border-dark-primary/50 dark:data-[status=active]:bg-dark-primary/20 dark:data-[status=active]:text-dark-on-surface',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
].join(' ');

/** User area item: 40px tall in the Stitch sidebar, 44px in the mobile drawer. */
export const userNavItemClass = `${navItemBase} h-11 lg:h-10`;

/** Server area item: 32px tall in the Stitch sidebar, 44px in the mobile drawer. */
export const serverNavItemClass = `${navItemBase} h-11 lg:h-8`;

/** Admin area item: 36px tall in the Stitch sidebar, 44px in the mobile drawer. */
export const adminNavItemClass = `${navItemBase} h-11 lg:h-9`;

/** A horizontal top-bar item: icon + label in a 36px chip (the `topbar` shell style). */
export const barNavItemClass = [
    'plasma-nav-item group inline-flex h-9 shrink-0 items-center gap-xs rounded-sm border border-transparent px-sm',
    'font-label text-label-md whitespace-nowrap',
    'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    'hover:bg-light-surface-container-high/70 hover:text-light-on-surface dark:hover:bg-dark-surface-container-high/70 dark:hover:text-dark-on-surface',
    'transition-colors duration-state-change ease-state-change',
    'data-[status=active]:border-light-primary/35 data-[status=active]:bg-light-primary/15 data-[status=active]:text-light-on-surface',
    'dark:data-[status=active]:border-dark-primary/50 dark:data-[status=active]:bg-dark-primary/20 dark:data-[status=active]:text-dark-on-surface',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
].join(' ');

/** A floating-rail item: an icon-only 40px square (the `rail` shell style). */
export const railNavItemClass = [
    'plasma-nav-item group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-transparent',
    'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    'hover:bg-light-surface-container-high hover:text-light-on-surface dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface',
    'transition-colors duration-state-change ease-state-change',
    'data-[status=active]:border-light-primary data-[status=active]:bg-light-primary data-[status=active]:text-light-on-primary',
    'dark:data-[status=active]:border-dark-primary dark:data-[status=active]:bg-dark-primary dark:data-[status=active]:text-dark-on-primary',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
].join(' ');

/** A bottom-dock item: icon above a short label in a 56px column (the `dock` shell style). */
export const dockNavItemClass = [
    'plasma-nav-item group flex h-14 min-w-14 max-w-24 shrink-0 flex-col items-center justify-center gap-0.5 rounded-sm border border-transparent px-xs',
    'font-label text-label-md',
    'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    'hover:bg-light-surface-container-high/70 hover:text-light-on-surface dark:hover:bg-dark-surface-container-high/70 dark:hover:text-dark-on-surface',
    'transition-colors duration-state-change ease-state-change',
    'data-[status=active]:border-light-primary/35 data-[status=active]:bg-light-primary/15 data-[status=active]:text-light-on-surface',
    'dark:data-[status=active]:border-dark-primary/50 dark:data-[status=active]:bg-dark-primary/20 dark:data-[status=active]:text-dark-on-surface',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
].join(' ');

/** The icon of a nav item: 16px (`text-title-md`), primary-tinted when the link is active. */
export const navIconClass = [
    'plasma-nav-icon shrink-0 text-title-md',
    'group-data-[status=active]:text-light-primary dark:group-data-[status=active]:text-dark-primary',
].join(' ');

export const navListClass = 'plasma-nav-list flex flex-col gap-xs';

/** The empty slot containers vanish so an unregistered slot leaves no stray gap. */
export const navSlotsClass = 'plasma-nav-slots';

/** Footer of the user/admin sidebars: user menu on the left, theme toggle on the right. */
export const sidebarFooterClass =
    'flex shrink-0 items-center justify-between gap-sm border-t border-light-outline pt-lg dark:border-dark-outline';

/** Footer of the server sidebar (the design uses a tighter top padding). */
export const serverSidebarFooterClass =
    'flex shrink-0 items-center justify-between gap-sm border-t border-light-outline pt-md dark:border-dark-outline';

/** The full user menu trigger in the sidebar footer: avatar, name and e-mail, on one line. */
export const userMenuTriggerClass = [
    'group flex min-h-11 min-w-0 flex-1 items-center gap-md rounded-sm text-start lg:min-h-0',
    'transition-opacity hover:opacity-85',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
].join(' ');

/** The `app.search` trigger inside the top bar: full search field from `md` up, icon button below. */
export const topbarSearchTriggerClass = [
    'plasma-search-trigger absolute inset-0 inline-flex h-full w-full items-center justify-center rounded-sm text-title-md',
    'border border-light-outline bg-light-surface-container text-light-on-surface-variant',
    'hover:bg-light-surface-container-high hover:text-light-on-surface',
    'dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface-variant',
    'dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface',
    'transition-colors duration-state-change ease-state-change',
    'md:border-0 md:bg-transparent md:hover:bg-transparent dark:md:bg-transparent dark:md:hover:bg-transparent',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary md:focus-visible:ring-0',
].join(' ');

/** The `app.search` trigger when it sits beside the brand of a sidebar (server area, hidden top bar). */
export const sidebarSearchTriggerClass = iconButtonClass;

/** The top bar's fake search field behind the `app.search` trigger. */
export const topbarSearchFieldClass = [
    'pointer-events-none hidden h-full w-full items-center rounded-sm',
    'border border-light-outline bg-light-surface dark:border-dark-outline dark:bg-dark-surface',
    // Focus lives on the overlay trigger; highlight the field like the Stitch input (border + 1px ring,
    // same colour -> one 2px line) instead of drawing a second ring around it.
    'group-focus-within:border-light-primary group-focus-within:ring-1 group-focus-within:ring-light-primary',
    'dark:group-focus-within:border-dark-primary dark:group-focus-within:ring-dark-primary',
    'md:flex',
].join(' ');

export const topbarSearchKbdClass = [
    'absolute right-sm rounded-sm border border-light-outline bg-light-surface-container-high px-sm py-xs',
    'font-mono text-mono-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant',
].join(' ');

/** The floating icon rail container (`rail` shell style, desktop only). */
export const railShellClass = [
    'plasma-rail sticky top-lg z-30 my-lg ml-lg flex h-[calc(100dvh_-_2rem)] w-16 shrink-0 flex-col items-center justify-between gap-md self-start',
    'rounded-2xl border border-light-outline bg-light-surface-container/75 p-sm backdrop-blur-md',
    'dark:border-dark-outline dark:bg-dark-surface-container/75',
].join(' ');

/** The bottom dock: a pointer-transparent fixed row holding the floating glass dock itself. */
export const dockContainerClass =
    'plasma-dock-wrap pointer-events-none fixed inset-x-0 bottom-[calc(1rem_+_env(safe-area-inset-bottom))] z-40 flex justify-center px-lg';

/** The glass pill pinned to the bottom of the viewport (`dock` shell style, desktop only). */
export const dockClass = [
    'plasma-dock pointer-events-auto flex max-w-full items-center gap-xs rounded-xl border border-light-outline',
    'bg-light-surface-container/90 p-xs shadow-lg backdrop-blur-md',
    'dark:border-dark-outline dark:bg-dark-surface-container/90',
].join(' ');

/** The server's sticky header in the `rail` and `dock` shell styles (state, name, address and power). */
export const serverHeaderClass = [
    'plasma-server-header sticky top-0 z-20 flex min-h-topbar shrink-0 flex-wrap items-center justify-between gap-md',
    'border-b border-light-outline bg-light-surface-container/75 px-lg py-sm backdrop-blur-md',
    'dark:border-dark-outline dark:bg-dark-surface-container/75 sm:px-xl',
].join(' ');

/** The server's two-row sticky top bar in the `topbar` shell style (identity row + navigation row). */
export const serverTopbarClass = [
    'plasma-server-topbar sticky top-0 z-20 flex shrink-0 flex-col gap-sm',
    'border-b border-light-outline bg-light-surface-container/75 px-lg py-sm backdrop-blur-md',
    'dark:border-dark-outline dark:bg-dark-surface-container/75 sm:px-xl',
].join(' ');

/** The sticky glass top bar's container classes (same recipe in the user and admin screens). */
export const topbarClass = [
    'h-topbar sticky top-0 z-20 flex shrink-0 items-center justify-between gap-lg',
    'border-b border-light-outline bg-light-surface-container/75 backdrop-blur-md dark:border-dark-outline dark:bg-dark-surface-container/75',
    'px-lg sm:px-xl',
].join(' ');

/** The sidebar's brand row: brand on the left, search / back / close on the right. */
export const sidebarHeaderClass = 'flex shrink-0 items-center justify-between gap-sm px-md pt-xs';
