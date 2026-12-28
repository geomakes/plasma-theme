import type { ReactNode } from 'react';
import { Menu } from 'lucide-react';
import type { AppLayoutModel } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { SchemeToggle } from './SchemeToggle';
import { UserMenu } from './UserMenu';
import { iconButtonClass, topbarClass } from './styles';
import { cn } from '../ui/cn';

export interface MobileBarProps {
    readonly model: AppLayoutModel;
    readonly brand: ReactNode;
    readonly drawerOpen: boolean;
    readonly onToggleDrawer: () => void;
}

/**
 * The below-`lg` bar of the areas without a visible top bar (every server screen, and any area
 * whose top bar the administrator hid): it holds the drawer's menu button, the wordmark and the
 * quick account controls so no page is left without navigation on a phone. Hidden from `lg` up.
 */
export function MobileBar({ model, brand, drawerOpen, onToggleDrawer }: MobileBarProps) {
    const { t } = useT('shell');

    return (
        <header className={cn(topbarClass, 'lg:hidden')} data-plasma-mobile-bar=''>
            <div className='flex min-w-0 items-center gap-md'>
                <button
                    type='button'
                    aria-expanded={drawerOpen}
                    aria-controls='plasma-sidebar'
                    aria-label={drawerOpen ? t('nav_close') : t('nav_open')}
                    className={iconButtonClass}
                    onClick={onToggleDrawer}
                >
                    <Menu className='size-5' aria-hidden />
                </button>
                <div className='flex min-w-0 items-center'>{brand}</div>
            </div>
            <div className='flex shrink-0 items-center gap-sm'>
                <SchemeToggle model={model} />
                <UserMenu model={model} variant='compact' />
            </div>
        </header>
    );
}
