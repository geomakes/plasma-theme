import { Icon } from '../icons';
import { useT } from '../i18n';
import { authIconButtonClass } from './styles';
import { cn } from '../ui/cn';
import { useTheme } from '../core/panelHost';

export interface ThemeToggleProps {
    readonly className?: string;
}

/**
 * The Stitch icon button: swaps the active scheme through the SDK (cookie + `<html>` class). The
 * glyph is the scheme the click moves to, as the theme's own scheme menu does: a sun while dark, a
 * moon while light. If the theme ever offers a single scheme the SDK ignores the switch.
 */
export function ThemeToggle({ className }: ThemeToggleProps) {
    const { scheme, setScheme } = useTheme();
    const { t } = useT('login');

    return (
        <button
            type='button'
            aria-label={t('theme_toggle')}
            className={cn(authIconButtonClass, className)}
            onClick={() => setScheme(scheme === 'dark' ? 'light' : 'dark')}
        >
            <Icon name={scheme === 'dark' ? 'light_mode' : 'dark_mode'} className='text-title-md' />
        </button>
    );
}
