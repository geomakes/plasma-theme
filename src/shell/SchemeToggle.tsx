import type { AppLayoutModel } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { iconButtonClass } from './styles';
import { cn } from '../ui/cn';

/**
 * The Stitch theme toggle: switches between dark and light with `model.setScheme`, and is only
 * drawn when the theme offers both schemes (`setScheme` is null otherwise). The icon shows the
 * scheme the click leads to: `light_mode` while dark, `dark_mode` while light.
 */
export function SchemeToggle({ model, className }: { readonly model: AppLayoutModel; readonly className?: string }) {
    const { t } = useT('shell');
    const { setScheme, scheme } = model;
    if (setScheme === null) return null;

    const next = scheme === 'dark' ? 'light' : 'dark';
    const label = next === 'light' ? t('scheme_use_light') : t('scheme_use_dark');

    return (
        <button
            type='button'
            aria-label={label}
            title={label}
            className={cn(iconButtonClass, className)}
            onClick={() => setScheme(next)}
        >
            <Icon name={scheme === 'dark' ? 'light_mode' : 'dark_mode'} className='text-title-md' />
        </button>
    );
}
