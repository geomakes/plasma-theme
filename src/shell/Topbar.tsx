import type { ReactNode } from 'react';
import { Menu } from 'lucide-react';
import { useShortcut } from '@pterodactyl/sdk';
import type { AppLayoutModel, NavItem } from '@pterodactyl/sdk/theme';
import type { TopbarOptions } from '../core/config';
import { useT } from '../i18n';
import { usePlasmaSettings } from '../core/themeSettings';
import { Icon } from '../icons';
import { LanguageSwitcher } from './LanguageSwitcher';
import { SchemeToggle } from './SchemeToggle';
import { UserMenu } from './UserMenu';
import { iconButtonClass, topbarClass, topbarSearchFieldClass, topbarSearchKbdClass } from './styles';
import { cn } from '../ui/cn';
import { PanelLink, useActiveNavItem } from '../core/panelHost';

const NO_ITEMS: readonly NavItem[] = [];

export interface TopbarProps {
    readonly model: AppLayoutModel;
    readonly options: TopbarOptions;
    readonly drawerOpen: boolean;
    readonly onToggleDrawer: () => void;
    /** The single `app.search` trigger placed in the bar (its fake field is drawn around it). */
    readonly search: ReactNode;
    /** `topbar` shell style: the bar carries the brand and the area's horizontal navigation. */
    readonly brand?: ReactNode;
    readonly nav?: ReactNode;
    /** Shows the scheme toggle and account menu from `lg` up (shells without a sidebar footer). */
    readonly desktopAccount?: boolean;
}

/**
 * The Stitch glass top bar of the dashboard, account and admin areas (the server area has none;
 * see `MobileBar` for its below-`lg` counterpart):
 * - dashboard: the search field at the start, utilities at the end;
 * - admin: the active admin page title and an "Admin" mini-box chip at the start, search and exit at
 *   the end;
 * - account: the Account breadcrumb at the start, search and utilities at the end.
 * Only real controls are drawn: the search view, the configured support/Discord links, the exit
 * to the client area for admins, the scheme switch and the account menu (both below `lg`, where
 * the sidebar footer is out of reach).
 */
export function Topbar({
    model,
    options,
    drawerOpen,
    onToggleDrawer,
    search,
    brand,
    nav,
    desktopAccount = false,
}: TopbarProps) {
    const { t } = useT('shell');
    const settings = usePlasmaSettings();
    const { area } = model;
    const isAdmin = area.kind === 'admin';
    const isAccount = area.kind === 'account';
    const isDashboard = area.kind === 'dashboard';
    const hasNav = nav !== undefined;
    const showAccount = hasNav || desktopAccount;
    const active = useActiveNavItem(isAdmin || isAccount ? area.nav.items : NO_ITEMS);
    const shortcut = useShortcut('mod+/', () => undefined, { when: false });
    const dashboardLink = model.links.find((link) => link.id === 'dashboard');

    const activeLabel = active?.label ?? null;
    const showCrumb = activeLabel !== null && active?.id !== 'index';
    const adminTitle = activeLabel ?? t('topbar_administration');
    const supportLabel = options.support?.kind === 'email' ? t('topbar_email_support') : t('topbar_support');
    const adminChip = (
        <span className='hidden shrink-0 items-center rounded-sm border border-light-outline bg-light-surface px-sm py-0.5 font-mono text-mono-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant sm:inline-flex'>
            {t('topbar_admin')}
        </span>
    );

    const searchField = (
        <div className='group relative flex h-9 w-9 shrink-0 items-center md:h-10 md:w-56 xl:w-80'>
            <div aria-hidden='true' className={topbarSearchFieldClass}>
                <Icon
                    name='search'
                    className='pointer-events-none absolute left-md text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant'
                />
                <span className='truncate pl-2xl pr-16 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {t('topbar_search')}
                </span>
                <kbd className={topbarSearchKbdClass}>{shortcut.label}</kbd>
            </div>
            {search}
        </div>
    );

    return (
        <header className={topbarClass} data-plasma-topbar=''>
            <div className={cn('flex min-w-0 items-center gap-md', hasNav && 'flex-1')}>
                {hasNav ? (
                    <>
                        {brand}
                        {isAdmin ? adminChip : null}
                        <span aria-hidden='true' className='h-6 w-px shrink-0 bg-light-outline dark:bg-dark-outline' />
                        <div className='min-w-0 flex-1'>{nav}</div>
                    </>
                ) : (
                    <>
                        <button
                            type='button'
                            aria-expanded={drawerOpen}
                            aria-controls='plasma-sidebar'
                            aria-label={drawerOpen ? t('nav_close') : t('nav_open')}
                            className={cn(iconButtonClass, 'lg:hidden')}
                            onClick={onToggleDrawer}
                        >
                            <Menu className='size-5' aria-hidden />
                        </button>
                        {isDashboard ? searchField : null}
                        {isAdmin ? (
                            <>
                                <p className='hidden min-w-0 truncate font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface md:block'>
                                    {adminTitle}
                                </p>
                                {adminChip}
                            </>
                        ) : null}
                        {isAccount ? (
                            <nav
                                aria-label={t('topbar_breadcrumb')}
                                className='hidden min-w-0 items-center gap-sm text-body-sm sm:flex'
                            >
                                {showCrumb ? (
                                    <>
                                        <PanelLink
                                            destination={{ to: '/account' }}
                                            exact
                                            className='truncate text-light-on-surface-variant transition-colors hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface dark:focus-visible:ring-dark-primary'
                                        >
                                            {t('topbar_account')}
                                        </PanelLink>
                                        <Icon
                                            name='chevron_right'
                                            className='shrink-0 text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                        />
                                        <span className='truncate font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                                            {activeLabel}
                                        </span>
                                    </>
                                ) : (
                                    <span className='truncate font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                                        {t('topbar_account')}
                                    </span>
                                )}
                            </nav>
                        ) : null}
                    </>
                )}
            </div>

            <div className='flex shrink-0 items-center gap-sm'>
                {isDashboard && !hasNav ? null : searchField}
                {settings.language_switcher === true && <LanguageSwitcher />}
                {options.support !== null && (
                    <a
                        href={options.support.href}
                        target='_blank'
                        rel='noopener noreferrer'
                        aria-label={supportLabel}
                        title={supportLabel}
                        className={iconButtonClass}
                    >
                        <Icon name={options.support.kind === 'email' ? 'mail' : 'support'} className='text-title-md' />
                    </a>
                )}
                {options.discordUrl !== null && (
                    <a
                        href={options.discordUrl}
                        target='_blank'
                        rel='noopener noreferrer'
                        aria-label={t('topbar_discord')}
                        title={t('topbar_discord')}
                        className={iconButtonClass}
                    >
                        <Icon name='forum' className='text-title-md' />
                    </a>
                )}
                {isAdmin && dashboardLink !== undefined ? (
                    <PanelLink
                        destination={dashboardLink.destination}
                        aria-label={t('topbar_exit_admin')}
                        title={t('topbar_exit_admin')}
                        className={iconButtonClass}
                    >
                        <Icon name='logout' className='text-title-md' />
                    </PanelLink>
                ) : null}
                {!isAdmin ? (
                    <button
                        type='button'
                        onClick={model.signOut}
                        disabled={model.signingOut}
                        aria-label={t('menu_sign_out')}
                        title={t('menu_sign_out')}
                        className={iconButtonClass}
                    >
                        <Icon name='logout' className='text-title-md' />
                    </button>
                ) : null}
                <SchemeToggle model={model} {...(showAccount ? {} : { className: 'lg:hidden' })} />
                {showAccount ? (
                    <UserMenu model={model} variant='compact' />
                ) : (
                    <div className='lg:hidden'>
                        <UserMenu model={model} variant='compact' />
                    </div>
                )}
            </div>
        </header>
    );
}
