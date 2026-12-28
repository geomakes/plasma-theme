import { useT } from '../i18n';
import { THEME_LOCALES, storeLocale } from '../core/locale';

/**
 * The topbar language button of the Stitch shell, drawn only when the theme's language switcher
 * setting is on. It changes the theme locale (see `core/locale.ts`).
 */
export function LanguageSwitcher() {
    const { locale } = useT('shell');
    const current = THEME_LOCALES.some((entry) => entry.code === locale) ? locale : 'en';

    return (
        <label className='relative inline-flex h-9 items-center gap-xs rounded-sm px-sm font-label text-label-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface'>
            <span className='sr-only'>Language</span>
            <span aria-hidden='true' className='uppercase'>
                {THEME_LOCALES.find((entry) => entry.code === current)?.short ?? 'EN'}
            </span>
            <select
                aria-label='Language'
                value={current}
                onChange={(event) => storeLocale(event.currentTarget.value)}
                className='absolute inset-0 cursor-pointer appearance-none opacity-0'
            >
                {THEME_LOCALES.map((entry) => (
                    <option key={entry.code} value={entry.code}>
                        {entry.label}
                    </option>
                ))}
            </select>
        </label>
    );
}
