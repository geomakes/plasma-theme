import { lazyView, type ThemeViews } from '@pterodactyl/sdk/theme';

/**
 * The account area's views, ready to spread into `defineTheme({ views })`:
 *
 *     views: { ...accountViews, ...otherAreas }
 *
 * The four core-routed pages (`page.account.overview`, `.api`, `.ssh`, `.activity`) and the
 * subviews they compose (`account.avatar`, `account.email`, `account.password`,
 * `account.twoFactor`, `account.apiKeys.*`, `account.sshKeys.*`). Every entry is a `lazyView`, so
 * the entry chunk does not pull the account forms, the OAuth queries, the QR code or the confirm
 * dialogs in with it.
 *
 * The Security and OAuth pages are not views: they are extension screens declared in
 * extension.json `ui.screens` (`account-security` at /account/security, `account-oauth` at
 * /account/oauth) and registered with `screens.register` in src/theme.tsx.
 *
 * `activity.log` is NOT in this map: the account activity page renders
 * `<View name='activity.log' scope='account' />`, and that shared block (all scopes) is owned and
 * exported by `src/activity`.
 */
export const accountViews = {
    'page.account.overview': lazyView(() => import('./AccountOverviewPage')),
    'page.account.api': lazyView(() => import('./ApiKeysPage')),
    'page.account.ssh': lazyView(() => import('./SshKeysPage')),
    'page.account.activity': lazyView(() => import('./AccountActivityPage')),
    'account.avatar': lazyView(() => import('./AvatarCard')),
    'account.email': lazyView(() => import('./EmailCard')),
    'account.password': lazyView(() => import('./PasswordCard')),
    'account.twoFactor': lazyView(() => import('./TwoFactorCard')),
    'account.apiKeys.create': lazyView(() => import('./ApiKeyCreateCard')),
    'account.apiKeys.list': lazyView(() => import('./ApiKeyListCard')),
    'account.sshKeys.create': lazyView(() => import('./SshKeyCreateCard')),
    'account.sshKeys.list': lazyView(() => import('./SshKeyListCard')),
} satisfies ThemeViews;
