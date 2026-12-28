import type { ReactNode } from 'react';
import { NamedIcon } from '@pterodactyl/sdk';
import type { AppLayoutLink, NavItem } from '@pterodactyl/sdk/theme';
import { screenBadgeKey, type LinkBadge, type ScreenBadgeRule } from '../core/navModel';
import { useT } from '../i18n';
import { Icon, type SymbolName } from '../icons';
import type { ResolvedCustomCategory, ResolvedCustomLink } from './customNavigation';
import type { NavEntry, NavSection } from './managedNavigation';
import type { NavGroup } from './navigationGroups';
import {
    adminNavItemClass,
    barNavItemClass,
    dockNavItemClass,
    iconButtonClass,
    navGroupLabelClass,
    navIconClass,
    navListClass,
    railNavItemClass,
    serverNavItemClass,
    sidebarHeaderClass,
    userNavItemClass,
} from './styles';
import { cn } from '../ui/cn';
import { Navigation, NavigationLink, PanelLink } from '../core/panelHost';

export type NavVariant = 'user' | 'server' | 'admin';

/** How a navigation item is laid out: the classic sidebar or one of the other shell styles. */
export type NavAppearance = 'sidebar' | 'rail' | 'bar' | 'dock';

const SERVER_ICONS: Readonly<Record<string, SymbolName>> = {
    dashboard: 'speed',
    index: 'terminal',
    files: 'folder',
    databases: 'database',
    schedules: 'schedule',
    users: 'group',
    backups: 'cloud_upload',
    network: 'lan',
    startup: 'rocket_launch',
    settings: 'tune',
    activity: 'monitoring',
};

const ADMIN_ICONS: Readonly<Record<string, SymbolName>> = {
    index: 'home',
    'theme-editor': 'palette',
    settings: 'settings',
    activity: 'monitoring',
    extensions: 'extension',
    themes: 'palette',
    api: 'api',
    databases: 'database',
    locations: 'public',
    nodes: 'lan',
    servers: 'dns',
    users: 'group',
    mounts: 'hard_drive',
    eggs: 'view_in_ar',
};

const USER_LINK_ICONS: Record<AppLayoutLink['id'], SymbolName> = {
    dashboard: 'grid_view',
    admin: 'admin_panel_settings',
    account: 'person',
};

export function navItemClassFor(variant: NavVariant, appearance: NavAppearance = 'sidebar'): string {
    if (appearance === 'rail') return railNavItemClass;
    if (appearance === 'bar') return barNavItemClass;
    if (appearance === 'dock') return dockNavItemClass;
    if (variant === 'server') return serverNavItemClass;
    if (variant === 'admin') return adminNavItemClass;

    return userNavItemClass;
}

/** The item's text: visible in the sidebar, bar and dock; visually hidden (but readable) in the rail. */
function navLabelClass(appearance: NavAppearance): string {
    return appearance === 'rail' ? 'plasma-nav-label sr-only' : 'plasma-nav-label min-w-0 flex-1 truncate';
}

/** Group captions stay in the sidebar/drawer; the icon-only rail and the compact bars drop them visually. */
export function navCaptionClass(appearance: NavAppearance): string {
    return appearance === 'sidebar' ? navGroupLabelClass : 'plasma-nav-caption sr-only';
}

export function navListClassFor(appearance: NavAppearance): string {
    if (appearance === 'rail') return 'plasma-nav-list flex flex-col items-center gap-xs';
    if (appearance === 'sidebar') return navListClass;

    return 'plasma-nav-list flex flex-row items-center gap-xs';
}

export function navBlockClass(appearance: NavAppearance): string {
    if (appearance === 'rail') return 'plasma-nav-block flex flex-col items-center gap-xs';
    if (appearance === 'sidebar') return 'flex flex-col gap-xs';

    return 'plasma-nav-block flex flex-row items-center gap-xs';
}

/**
 * `title` (hover) and, on the icon-only rail, `aria-label` (focus and the accessible name). The
 * badge text rides in the title when the pill is hidden by the rail or the dock.
 */
function linkIdentity(
    appearance: NavAppearance,
    label: string,
    badgeText: string | null = null
): { readonly title?: string; readonly 'aria-label'?: string } {
    if (appearance === 'sidebar') return {};
    const title = badgeText !== null && appearance !== 'bar' ? `${label} — ${badgeText}` : label;

    return appearance === 'rail' ? { title, 'aria-label': label } : { title };
}

function BadgePill({ badge }: { readonly badge: LinkBadge }) {
    return (
        <span
            className='plasma-nav-badge'
            style={{
                ...(badge.background === null ? {} : { backgroundColor: badge.background }),
                ...(badge.color === null ? {} : { color: badge.color }),
            }}
        >
            {badge.icon !== null && <NamedIcon name={badge.icon} size={12} aria-hidden />}
            {badge.text}
        </span>
    );
}

/** The icon of a Panel nav item: the Stitch symbol for the ids the design shows, else the delivered lucide icon. */
export function PanelNavGlyph({ item, variant }: { readonly item: NavItem; readonly variant: NavVariant }) {
    const symbol =
        variant === 'server' ? SERVER_ICONS[item.id] : variant === 'admin' ? ADMIN_ICONS[item.id] : undefined;

    if (symbol !== undefined) return <Icon name={symbol} className={navIconClass} />;
    if (item.icon !== null && item.icon !== '')
        return <NamedIcon name={item.icon} className={navIconClass} aria-hidden />;

    return <Icon name='apps' className={navIconClass} />;
}

/** The icon of a `layout.app` link (Dashboard, Account, Administration), in the design's glyphs. */
export function PrimaryLinkGlyph({ link }: { readonly link: AppLayoutLink }) {
    return <Icon name={USER_LINK_ICONS[link.id]} className={navIconClass} />;
}

/**
 * One model link (dashboard, account, admin) as a Stitch nav item. `PanelLink` marks the item
 * active with `data-status="active"` and `aria-current="page"`; the class recipe styles both.
 */
export function PrimaryNavLink({
    link,
    icon = null,
    variant,
    appearance = 'sidebar',
}: {
    readonly link: AppLayoutLink;
    /** The administrator's icon for the link; null draws the design's. */
    readonly icon?: string | null;
    readonly variant: NavVariant;
    readonly appearance?: NavAppearance;
}) {
    return (
        <li>
            <PanelLink
                destination={link.destination}
                exact={link.exact}
                className={navItemClassFor(variant, appearance)}
                {...linkIdentity(appearance, link.label)}
            >
                {icon === null ? (
                    <PrimaryLinkGlyph link={link} />
                ) : (
                    <NamedIcon name={icon} className={navIconClass} aria-hidden />
                )}
                <span className={navLabelClass(appearance)}>{link.label}</span>
            </PanelLink>
        </li>
    );
}

/** The dashboard's list: the panel's links and the administrator's own, in his order. */
export function PrimaryNavList({
    entries,
    appearance = 'sidebar',
}: {
    readonly entries: readonly NavEntry<AppLayoutLink>[];
    readonly appearance?: NavAppearance;
}) {
    return (
        <ul role='list' className={navListClassFor(appearance)}>
            {entries.map((entry) =>
                entry.kind === 'page' ? (
                    <PrimaryNavLink
                        key={entry.page.id}
                        link={entry.page}
                        icon={entry.icon}
                        variant='user'
                        appearance={appearance}
                    />
                ) : (
                    <CustomLinkItem
                        key={`custom:${entry.entry.link.id}`}
                        entry={entry.entry}
                        variant='user'
                        appearance={appearance}
                    />
                )
            )}
        </ul>
    );
}

export interface PanelNavItemsProps {
    readonly items: readonly NavItem[];
    /** The administrator's icon for the items; null draws the design's. */
    readonly icon?: string | null;
    /** Plasma "badge" rows that hide or relabel extension screens (from `screenBadgeRules`). */
    readonly badges: ReadonlyMap<string, ScreenBadgeRule>;
    readonly variant: NavVariant;
    readonly appearance?: NavAppearance;
}

/**
 * The Panel's own items through `<Navigation>`: permission- and predicate-gated, with an extension
 * screen's live badge (or the Plasma badge row for it). Renders `<li>`s for the caller's list.
 */
export function PanelNavItems({ items, icon = null, badges, variant, appearance = 'sidebar' }: PanelNavItemsProps) {
    const shown = items.filter(
        (item) =>
            item.extensionId === undefined || badges.get(screenBadgeKey(item.extensionId, item.id))?.hidden !== true
    );

    return (
        <Navigation items={shown}>
            {(item, { badge }) => {
                const custom =
                    item.extensionId === undefined ? undefined : badges.get(screenBadgeKey(item.extensionId, item.id));

                return (
                    <li key={`${item.extensionId ?? 'core'}:${item.id}`}>
                        <NavigationLink
                            item={item}
                            className={navItemClassFor(variant, appearance)}
                            {...linkIdentity(appearance, item.label, custom?.badge?.text ?? null)}
                        >
                            {icon === null ? (
                                <PanelNavGlyph item={item} variant={variant} />
                            ) : (
                                <NamedIcon name={icon} className={navIconClass} aria-hidden />
                            )}
                            <span className={navLabelClass(appearance)}>{item.label}</span>
                            {custom?.badge ? <BadgePill badge={custom.badge} /> : badge}
                        </NavigationLink>
                    </li>
                );
            }}
        </Navigation>
    );
}

/** A resolved Plasma link: in-panel route through `PanelLink`, anything else a plain anchor. */
export function CustomLinkItem({
    entry,
    variant,
    appearance = 'sidebar',
}: {
    readonly entry: ResolvedCustomLink;
    readonly variant: NavVariant;
    readonly appearance?: NavAppearance;
}) {
    const { link, target } = entry;
    const className = navItemClassFor(variant, appearance);
    const opensNew = link.newTab || (target.kind === 'href' && target.external);
    const newTabProps = opensNew ? { target: '_blank', rel: 'noopener noreferrer' } : {};
    const identity = linkIdentity(appearance, link.label, link.badge?.text ?? null);
    const content = (
        <>
            {link.icon !== null && <NamedIcon name={link.icon} className={navIconClass} aria-hidden />}
            <span className={navLabelClass(appearance)}>{link.label}</span>
            {link.badge !== null ? <BadgePill badge={link.badge} /> : null}
            {opensNew && appearance !== 'rail' && appearance !== 'dock' ? (
                <Icon
                    name='open_in_new'
                    className='plasma-nav-external shrink-0 text-label-lg text-light-on-surface-variant opacity-70 dark:text-dark-on-surface-variant'
                />
            ) : null}
        </>
    );

    return (
        <li>
            {target.kind === 'route' ? (
                <PanelLink destination={target.destination} className={className} {...identity} {...newTabProps}>
                    {content}
                </PanelLink>
            ) : (
                <a href={target.href} className={className} {...identity} {...newTabProps}>
                    {content}
                </a>
            )}
        </li>
    );
}

/** A custom link category (or a heading-less run of top-level links) as its own block. */
export function CustomCategoryBlock({
    category,
    variant,
    appearance = 'sidebar',
}: {
    readonly category: ResolvedCustomCategory;
    readonly variant: NavVariant;
    readonly appearance?: NavAppearance;
}) {
    return (
        <div className={navBlockClass(appearance)}>
            {category.label !== '' && (
                <p className={cn(navCaptionClass(appearance), 'flex items-center gap-xs')}>
                    {category.icon !== null && <NamedIcon name={category.icon} size={14} aria-hidden />}
                    <span className='min-w-0 truncate'>{category.label}</span>
                </p>
            )}
            <ul role='list' className={navListClassFor(appearance)}>
                {category.links.map((entry) => (
                    <CustomLinkItem key={entry.link.id} entry={entry} variant={variant} appearance={appearance} />
                ))}
            </ul>
        </div>
    );
}

export interface NavGroupBlockProps {
    readonly group: NavGroup;
    readonly badges: ReadonlyMap<string, ScreenBadgeRule>;
    readonly variant: NavVariant;
    readonly appearance?: NavAppearance;
}

/** One admin group: its caption and the Panel items. */
export function NavGroupBlock({ group, badges, variant, appearance = 'sidebar' }: NavGroupBlockProps) {
    return (
        <div className={navBlockClass(appearance)}>
            <p className={navCaptionClass(appearance)}>{group.label}</p>
            <ul role='list' className={navListClassFor(appearance)}>
                <PanelNavItems items={group.items} badges={badges} variant={variant} appearance={appearance} />
            </ul>
        </div>
    );
}

/** One section of the server navigation: the panel's pages and the administrator's links, in his order. */
export function NavSectionBlock({
    section,
    badges,
    appearance = 'sidebar',
}: {
    readonly section: NavSection;
    readonly badges: ReadonlyMap<string, ScreenBadgeRule>;
    readonly appearance?: NavAppearance;
}) {
    return (
        <div className={navBlockClass(appearance)}>
            {section.label !== '' && (
                <p className={cn(navCaptionClass(appearance), section.icon !== null && 'flex items-center gap-xs')}>
                    {section.icon !== null && <NamedIcon name={section.icon} size={14} aria-hidden />}
                    {section.label}
                </p>
            )}
            <ul role='list' className={navListClassFor(appearance)}>
                {section.entries.map((entry) =>
                    entry.kind === 'page' ? (
                        <PanelNavItems
                            key={`${entry.page.extensionId ?? 'core'}:${entry.page.id}`}
                            items={[entry.page]}
                            icon={entry.icon}
                            badges={badges}
                            variant='server'
                            appearance={appearance}
                        />
                    ) : (
                        <CustomLinkItem
                            key={`custom:${entry.entry.link.id}`}
                            entry={entry.entry}
                            variant='server'
                            appearance={appearance}
                        />
                    )
                )}
            </ul>
        </div>
    );
}

/** The administrator's "Everywhere" links, under their own caption. */
export function EverywhereLinks({
    categories,
    variant,
    appearance = 'sidebar',
}: {
    readonly categories: readonly ResolvedCustomCategory[];
    readonly variant: NavVariant;
    readonly appearance?: NavAppearance;
}) {
    const { t } = useT('shell');
    if (categories.length === 0) return null;

    return (
        <div className={navBlockClass(appearance)}>
            <p className={navCaptionClass(appearance)}>{t('nav_links')}</p>
            {categories.map((category) => (
                <CustomCategoryBlock key={category.id} category={category} variant={variant} appearance={appearance} />
            ))}
        </div>
    );
}

export interface SidebarHeaderProps {
    readonly brand: ReactNode;
    /** The `app.search` trigger when it lives in the sidebar (server area, or a hidden top bar). */
    readonly search: ReactNode;
    /** A server's back link, shown before the drawer's close button. */
    readonly children?: ReactNode;
    readonly onCloseDrawer: () => void;
}

/** The sidebar's brand row: brand at the start, search, optional action and the mobile close button. */
export function SidebarHeader({ brand, search, children, onCloseDrawer }: SidebarHeaderProps) {
    const { t } = useT('shell');

    return (
        <div className={sidebarHeaderClass}>
            {brand}
            <div className='flex shrink-0 items-center gap-xs'>
                {search}
                {children}
                <button
                    type='button'
                    aria-label={t('nav_close')}
                    className={cn(iconButtonClass, 'lg:hidden')}
                    onClick={onCloseDrawer}
                >
                    <Icon name='close' className='text-title-md' />
                </button>
            </div>
        </div>
    );
}
