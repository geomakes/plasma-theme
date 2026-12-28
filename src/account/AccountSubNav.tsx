import { NamedIcon } from '@pterodactyl/sdk';
import { visibleNavigation } from '../core/navModel';
import { useT } from '../i18n';
import { Icon, type SymbolName } from '../icons';
import { resolveCustomCategories } from '../shell/customNavigation';
import { arrangePages } from '../shell/managedNavigation';
import { usePlasmaLinks } from '../shell/plasmaLinks';
import { subNavActiveClass, subNavClass, subNavIdleClass, subNavLinkClass } from './styles';
import { cn } from '../ui/cn';
import { PanelLink } from '../core/panelHost';
import { AccountScreenLink } from './AccountScreenLink';

/** The account page whose route is active; the active tab gets `aria-current="page"`. */
export type AccountTab = 'profile' | 'security' | 'oauth' | 'api' | 'ssh' | 'activity';

interface RouteTab {
    readonly kind: 'route';
    readonly key: string;
    readonly icon: SymbolName;
    readonly href: '/account' | '/account/api' | '/account/ssh' | '/account/activity';
    readonly tab: 'profile' | 'api' | 'ssh' | 'activity';
}

interface ExtensionTab {
    readonly kind: 'extension';
    readonly key: string;
    readonly icon: SymbolName;
    /** An extension screen declared in extension.json `ui.screens` (account area). */
    readonly href: '/account/security' | '/account/oauth';
    readonly tab: 'security' | 'oauth';
}

type Tab = RouteTab | ExtensionTab;

/*
 * The six Stitch account tabs, in Stitch order. Profile, API Keys, SSH Keys and Activity are core
 * Panel routes; Security and OAuth are extension screens mounted at the paths extension.json declares.
 * All of them navigate in place.
 */
const TABS: readonly Tab[] = [
    { kind: 'route', key: 'tab_profile', icon: 'person', href: '/account', tab: 'profile' },
    { kind: 'extension', key: 'tab_security', icon: 'shield', href: '/account/security', tab: 'security' },
    { kind: 'extension', key: 'tab_oauth', icon: 'link', href: '/account/oauth', tab: 'oauth' },
    { kind: 'route', key: 'tab_api', icon: 'key', href: '/account/api', tab: 'api' },
    { kind: 'route', key: 'tab_ssh', icon: 'terminal', href: '/account/ssh', tab: 'ssh' },
    { kind: 'route', key: 'tab_activity', icon: 'history', href: '/account/activity', tab: 'activity' },
];

/**
 * The Stitch horizontal account sub-navigation shared by the six account pages, arranged by the
 * administrator's account links: order, names, icons, hidden tabs and tabs of his own.
 */
export function AccountSubNav({ active }: { readonly active: AccountTab }) {
    const { t } = useT('account');
    const links = usePlasmaLinks();
    const { entries, categories } = arrangePages(
        TABS.map((tab) => ({ pathname: tab.href, page: { ...tab, label: t(tab.key) } })),
        resolveCustomCategories(visibleNavigation(links, 'account', []), null)
    );
    // Tabs have no captions, so the links of a named category follow as plain tabs.
    const tabs = [
        ...entries,
        ...categories.flatMap(({ links: rows }) => rows.map((entry) => ({ kind: 'custom', entry }) as const)),
    ];

    return (
        <nav aria-label={t('subnav_label')} className={subNavClass} data-plasma-account-subnav=''>
            {tabs.map((item) => {
                if (item.kind === 'custom') {
                    const { link, target } = item.entry;
                    const className = cn(subNavLinkClass, subNavIdleClass);
                    const content = (
                        <>
                            {link.icon !== null && <NamedIcon name={link.icon} size={16} aria-hidden />}
                            <span>{link.label}</span>
                        </>
                    );
                    const newTab = link.newTab || (target.kind === 'href' && target.external);
                    const newTabProps = newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {};

                    return target.kind === 'route' ? (
                        <PanelLink
                            key={`custom:${link.id}`}
                            destination={target.destination}
                            className={className}
                            {...newTabProps}
                        >
                            {content}
                        </PanelLink>
                    ) : (
                        <a key={`custom:${link.id}`} href={target.href} className={className} {...newTabProps}>
                            {content}
                        </a>
                    );
                }

                const tab = item.page;
                const current = tab.tab === active;
                const className = cn(subNavLinkClass, current ? subNavActiveClass : subNavIdleClass);
                const content = (
                    <>
                        {item.icon === null ? (
                            <Icon
                                name={tab.icon}
                                className={cn('text-title-md', current && 'text-light-primary dark:text-dark-primary')}
                            />
                        ) : (
                            <NamedIcon name={item.icon} size={16} aria-hidden />
                        )}
                        <span>{tab.label}</span>
                    </>
                );

                if (tab.kind === 'route') {
                    return (
                        <PanelLink
                            key={tab.key}
                            destination={{ to: tab.href }}
                            exact
                            aria-current={current ? 'page' : undefined}
                            className={className}
                            data-plasma-account-tab={tab.tab}
                        >
                            {content}
                        </PanelLink>
                    );
                }

                return (
                    <AccountScreenLink
                        key={tab.key}
                        screen={tab.tab}
                        aria-current={current ? 'page' : undefined}
                        className={className}
                        data-plasma-account-tab={tab.tab}
                    >
                        {content}
                    </AccountScreenLink>
                );
            })}
        </nav>
    );
}
