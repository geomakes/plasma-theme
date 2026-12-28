import { useId } from 'react';
import type { ThemeSchemePreference } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon, type SymbolName } from '../icons';
import { AccountCard } from './AccountCard';
import { useTheme } from '../core/panelHost';

interface SchemeOption {
    readonly value: ThemeSchemePreference;
    readonly labelKey: 'appearance_dark' | 'appearance_light' | 'appearance_system';
    readonly icon: SymbolName;
}

const SCHEMES: readonly SchemeOption[] = [
    { value: 'dark', labelKey: 'appearance_dark', icon: 'dark_mode' },
    { value: 'light', labelKey: 'appearance_light', icon: 'light_mode' },
    { value: 'system', labelKey: 'appearance_system', icon: 'desktop_windows' },
];

/**
 * The Stitch "Appearance" card of the Profile screen, wired to the theme's real scheme preference:
 * only the schemes the theme offers are listed (plus System), and picking one stores it through
 * `useTheme`'s `setScheme` (the cookie and `<html>` class the shell's scheme switch also uses).
 */
export function AppearanceCard() {
    const { t } = useT('account');
    const { preference, schemes, setScheme } = useTheme();
    const groupName = useId();
    const options = SCHEMES.filter(
        (option) => option.value === 'system' || schemes.some((scheme) => scheme === option.value)
    );

    return (
        <AccountCard icon='dark_mode' title={t('appearance_title')} description={t('appearance_description')}>
            <fieldset className='grid grid-cols-3 gap-sm' data-plasma-appearance=''>
                <legend className='sr-only'>{t('appearance_group')}</legend>
                {options.map((option) => {
                    const active = preference === option.value;

                    return (
                        <label
                            key={option.value}
                            className={[
                                'flex cursor-pointer flex-col items-center justify-center gap-xs rounded-sm border px-md py-lg',
                                'font-label text-label-md transition-all duration-state-change ease-state-change',
                                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-light-primary dark:has-[:focus-visible]:ring-dark-primary',
                                active
                                    ? 'border-light-primary bg-light-primary/15 text-light-on-surface dark:border-dark-primary dark:bg-dark-primary/15 dark:text-dark-on-surface'
                                    : 'border-light-outline bg-light-surface text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface',
                            ].join(' ')}
                        >
                            <input
                                type='radio'
                                name={groupName}
                                value={option.value}
                                checked={active}
                                onChange={() => setScheme(option.value)}
                                className='sr-only'
                            />
                            <Icon
                                name={option.icon}
                                className={
                                    active ? 'text-title-md text-light-primary dark:text-dark-primary' : 'text-title-md'
                                }
                            />
                            <span>{t(option.labelKey)}</span>
                        </label>
                    );
                })}
            </fieldset>
        </AccountCard>
    );
}
