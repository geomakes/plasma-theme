import { LogOut, Monitor, Moon, Palette, Shield, Sun, UserRound } from 'lucide-react';
import { DropdownMenu, type ExtensionPanelDestination } from '@pterodactyl/sdk';
import type { AppLayoutModel } from '@pterodactyl/sdk/theme';
import { EXTENSION_ID } from '../core/extension';
import { useT } from '../i18n';
import { isRegisteredScreen } from './destinations';
import { iconButtonClass, userMenuTriggerClass } from './styles';
import { UserAvatar } from './UserAvatar';

const themeEditor: ExtensionPanelDestination = { extension: EXTENSION_ID, screen: 'theme-editor' };

export interface UserMenuProps {
    readonly model: AppLayoutModel;
    /** `full` is the sidebar footer block (avatar, name, e-mail); `compact` is the avatar-only top-bar trigger. */
    readonly variant: 'full' | 'compact';
}

/**
 * The account menu: the user's account, the Plasma theme editor and the admin area for root
 * admins, the three colour-scheme choices, and sign out. The trigger is the Stitch user block in
 * the sidebar footer (or an avatar icon button in the mobile top bar).
 */
export function UserMenu({ model, variant }: UserMenuProps) {
    const { t } = useT('shell');
    const { user, setScheme } = model;
    const full = variant === 'full';

    return (
        <DropdownMenu
            triggerClassName={full ? userMenuTriggerClass : iconButtonClass}
            triggerContent={
                <>
                    <UserAvatar username={user.username} image={user.avatar} />
                    {full ? (
                        <span className='flex min-w-0 flex-col'>
                            <span className='truncate font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                                {user.username}
                            </span>
                            <span className='truncate font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                {user.email}
                            </span>
                        </span>
                    ) : null}
                    <span className='sr-only'>{t('menu_label', { username: user.username })}</span>
                </>
            }
        >
            <DropdownMenu.Item icon={UserRound} destination={{ to: '/account' }}>
                {t('menu_account')}
            </DropdownMenu.Item>
            {user.rootAdmin && isRegisteredScreen(themeEditor) && (
                <DropdownMenu.Item icon={Palette} destination={themeEditor}>
                    {t('menu_theme_editor')}
                </DropdownMenu.Item>
            )}
            {user.rootAdmin && (
                <DropdownMenu.Item icon={Shield} destination={{ to: '/panel' }}>
                    {t('menu_admin')}
                </DropdownMenu.Item>
            )}
            {setScheme !== null && (
                <>
                    <DropdownMenu.Item
                        icon={Sun}
                        checked={model.preference === 'light'}
                        onClick={() => setScheme('light')}
                    >
                        {t('scheme_light')}
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                        icon={Moon}
                        checked={model.preference === 'dark'}
                        onClick={() => setScheme('dark')}
                    >
                        {t('scheme_dark')}
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                        icon={Monitor}
                        checked={model.preference === 'system'}
                        onClick={() => setScheme('system')}
                    >
                        {t('scheme_system')}
                    </DropdownMenu.Item>
                </>
            )}
            <DropdownMenu.Item icon={LogOut} danger onClick={model.signOut}>
                {t('menu_sign_out')}
            </DropdownMenu.Item>
        </DropdownMenu>
    );
}
