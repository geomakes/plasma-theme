import { useId } from 'react';
import { useBlurIps } from '../core/privacy';
import { useT } from '../i18n';
import { AccountCard } from './AccountCard';
import { cardDescriptionClass } from './styles';

/**
 * The Stitch "Privacy mode" card of the Security account page. The checkbox is the theme's real
 * IP blur preference from `core/privacy.ts` (`localStorage` + `<html data-plasma-blur-ips>`), on
 * by default; addresses marked with `plasma-ip` across the panel blur while it is checked.
 */
export function PrivacyCard() {
    const { t } = useT('account');
    const [blur, setBlur] = useBlurIps();
    const checkboxId = useId();

    return (
        <AccountCard icon='visibility_off' title={t('privacy_title')}>
            <p className={cardDescriptionClass}>{t('privacy_body')}</p>
            <label
                htmlFor={checkboxId}
                className='flex cursor-pointer items-center justify-between gap-md rounded-sm border border-light-outline bg-light-surface p-md dark:border-dark-outline dark:bg-dark-surface'
            >
                <span className='font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                    {t('privacy_toggle')}
                </span>
                <input
                    id={checkboxId}
                    type='checkbox'
                    checked={blur}
                    onChange={(event) => setBlur(event.currentTarget.checked)}
                    className='h-5 w-5 shrink-0 rounded-sm border-light-outline bg-light-surface-container text-light-primary accent-light-primary focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-primary dark:accent-dark-primary dark:focus:ring-dark-primary'
                />
            </label>
        </AccountCard>
    );
}
