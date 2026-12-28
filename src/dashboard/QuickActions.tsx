import type { ReactNode } from 'react';
import { readBilling, readTopbar, useProviderConfig } from '../core/config';
import { usePlasmaSettings } from '../core/themeSettings';
import { useT } from '../i18n';
import { Icon, type SymbolName } from '../icons';
import { PanelLink } from '../core/panelHost';
import { THEME_EDITOR_PATH } from '../core/extension';

/*
 * The Stitch quick-action strip, filled only from real provider settings: support and Discord
 * come from the same reads the topbar uses, billing from its own read, and the deploy card exists
 * only when the list model says the visitor may create servers. Visitors never see a card without a link.
 */

type QuickAction =
    | {
          readonly key: string;
          readonly icon: SymbolName;
          readonly title: string;
          readonly subtitle: string;
          readonly primary: boolean;
          readonly kind: 'route';
          readonly to: '/panel/servers/new';
      }
    | {
          readonly key: string;
          readonly icon: SymbolName;
          readonly title: string;
          readonly subtitle: string;
          readonly primary: boolean;
          readonly kind: 'link';
          readonly href: string;
          readonly newTab: boolean;
      };

const ACTION_BASE =
    'h-full rounded-lg p-lg flex items-center gap-md transition-colors duration-state-change ease-state-change';
const ACTION_SURFACE =
    'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline hover:border-light-primary/50 dark:hover:border-dark-primary/50';
const ACTION_PRIMARY =
    'bg-light-primary/15 dark:bg-dark-primary/15 border border-light-primary/40 dark:border-dark-primary/40 hover:border-light-primary dark:hover:border-dark-primary';
const TILE_BASE = 'w-10 h-10 rounded flex items-center justify-center shrink-0';
const TILE_SURFACE =
    'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-primary dark:text-dark-primary';
const TILE_PRIMARY = 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary';

function QuickActionBody({ action }: { readonly action: QuickAction }): ReactNode {
    return (
        <>
            <span className={`${TILE_BASE} ${action.primary ? TILE_PRIMARY : TILE_SURFACE}`}>
                <Icon name={action.icon} className='text-headline-md' />
            </span>
            <span className='flex flex-col min-w-0'>
                <span className='font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate'>
                    {action.title}
                </span>
                <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate'>
                    {action.subtitle}
                </span>
            </span>
        </>
    );
}

export function QuickActions({ canCreateServers }: { readonly canCreateServers: boolean }) {
    const { t } = useT('dashboard');
    const { quick_actions_order: quickActionsOrder } = usePlasmaSettings();
    const config = useProviderConfig();
    const topbar = readTopbar(config);
    const billing = readBilling(config);
    const actions: QuickAction[] = [];
    // Administrators see every card the editor lists; one whose link was never set leads to its settings.
    const setUp = (key: string, icon: SymbolName, title: string): QuickAction => ({
        key,
        icon,
        title,
        subtitle: t('quick_set_up'),
        primary: false,
        kind: 'link',
        href: THEME_EDITOR_PATH,
        newTab: false,
    });

    if (topbar.support !== null) {
        actions.push({
            key: 'support',
            icon: 'support_agent',
            title: t('quick_support_title'),
            subtitle: t(topbar.support.kind === 'email' ? 'quick_support_email' : 'quick_support_web'),
            primary: false,
            kind: 'link',
            href: topbar.support.href,
            newTab: topbar.support.kind === 'web',
        });
    } else if (canCreateServers && config.support_link.trim() === '') {
        actions.push(setUp('support', 'support_agent', t('quick_support_title')));
    }
    if (billing.enabled) {
        actions.push({
            key: 'billing',
            icon: 'receipt_long',
            title: t('quick_billing_title'),
            subtitle: t('quick_billing_sub'),
            primary: false,
            kind: 'link',
            href: billing.url,
            newTab: true,
        });
    } else if (canCreateServers && config.billing_url.trim() === '') {
        actions.push(setUp('billing', 'receipt_long', t('quick_billing_title')));
    }
    if (canCreateServers) {
        actions.push({
            key: 'deploy',
            icon: 'add_box',
            title: t('quick_deploy_title'),
            subtitle: t('quick_deploy_sub'),
            primary: false,
            kind: 'route',
            to: '/panel/servers/new',
        });
    }
    if (topbar.discordUrl !== null) {
        actions.push({
            key: 'community',
            icon: 'forum',
            title: t('quick_community_title'),
            subtitle: t('quick_community_sub'),
            primary: true,
            kind: 'link',
            href: topbar.discordUrl,
            newTab: true,
        });
    } else if (canCreateServers && config.discord_invite_link.trim() === '') {
        actions.push(setUp('community', 'forum', t('quick_community_title')));
    }

    if (actions.length === 0) return null;

    // quick_actions_order: comma separated keys (support, billing, deploy, community); unknown or
    // missing keys keep their built-in order after the listed ones.
    const order = quickActionsOrder
        .split(',')
        .map((key) => key.trim())
        .filter((key) => key !== '');
    if (order.length > 0) {
        const rank = (key: string): number => {
            const index = order.indexOf(key);

            return index === -1 ? order.length : index;
        };
        actions.sort((left, right) => rank(left.key) - rank(right.key));
    }

    const columns =
        actions.length >= 4
            ? 'lg:grid-cols-4'
            : actions.length === 3
              ? 'lg:grid-cols-3'
              : actions.length === 2
                ? 'lg:grid-cols-2'
                : 'lg:grid-cols-1';
    const grid =
        actions.length === 1
            ? 'grid grid-cols-1 gap-md items-stretch'
            : `grid grid-cols-1 sm:grid-cols-2 gap-md items-stretch ${columns}`;

    return (
        <section aria-label={t('quick_region')} className={grid}>
            {actions.map((action) => {
                const className = `${ACTION_BASE} ${action.primary ? ACTION_PRIMARY : ACTION_SURFACE}`;
                const body = <QuickActionBody action={action} />;

                return action.kind === 'route' ? (
                    <PanelLink key={action.key} destination={{ to: action.to }} className={className}>
                        {body}
                    </PanelLink>
                ) : (
                    <a
                        key={action.key}
                        href={action.href}
                        className={className}
                        {...(action.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    >
                        {body}
                    </a>
                );
            })}
        </section>
    );
}
