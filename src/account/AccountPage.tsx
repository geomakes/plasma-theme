import type { ReactNode } from 'react';
import { AccountFooter } from './AccountFooter';
import { AccountSubNav, type AccountTab } from './AccountSubNav';
import { pageDescriptionClass, pageTitleClass } from './styles';
import { cn } from '../ui/cn';

export interface AccountPageProps {
    readonly title: string;
    readonly description: string;
    readonly active: AccountTab;
    readonly className?: string | undefined;
    readonly children: ReactNode;
}

/**
 * The Stitch account page frame shared by Profile, Security, OAuth, API Keys, SSH Keys and
 * Activity: the page header (title + description), the horizontal account sub-navigation, the
 * page content, and the copyright footer at the bottom. The app shell (sidebar, top bar, ambient
 * orbs, main padding) is drawn by `layout.app`.
 */
export function AccountPage({ title, description, active, className, children }: AccountPageProps) {
    return (
        <div className={cn('flex flex-1 flex-col gap-lg', className)} data-plasma-account-page={active}>
            <div className='flex flex-col gap-md'>
                <div>
                    <h1 className={pageTitleClass}>{title}</h1>
                    <p className={pageDescriptionClass}>{description}</p>
                </div>
                <div>
                    <AccountSubNav active={active} />
                </div>
            </div>
            {children}
            <AccountFooter />
        </div>
    );
}
