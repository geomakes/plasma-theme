import { THEME_LOCALES, storeLocale } from '../core/locale';
import { useT } from '../i18n';
import { Icon } from '../icons';

/**
 * The Stitch login header language button: a globe, the current language name and a chevron.
 * The native select sits invisibly over it (same option list) and writes through the theme locale
 * store, so the theme strings follow at once.
 */
export function AuthLanguageSelect() {
    const { locale } = useT('login');
    const current = THEME_LOCALES.find((entry) => entry.code === locale) ?? THEME_LOCALES[0];

    return (
        <div className='relative inline-flex h-11 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container px-md font-label text-label-sm text-light-on-surface transition-colors hover:bg-light-surface-container-high lg:h-9 dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high'>
            <Icon
                name='language'
                className='text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant'
            />
            <span>{current.label}</span>
            <Icon
                name='expand_more'
                className='text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'
            />
            <select
                aria-label='Select language'
                value={current.code}
                onChange={(event) => storeLocale(event.currentTarget.value)}
                className='absolute inset-0 cursor-pointer appearance-none opacity-0'
            >
                {THEME_LOCALES.map((entry) => (
                    <option key={entry.code} value={entry.code}>
                        {entry.label}
                    </option>
                ))}
            </select>
        </div>
    );
}
