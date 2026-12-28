import { Package } from 'lucide-react';
import { PanelEmpty } from '../kit';

/** Plasma Addons: the list of modules for this panel. The theme knows of none by itself. */
export default function AddonsSection() {
    return (
        <div className='flex flex-col gap-lg p-lg' data-plasma-addons=''>
            <header className='flex flex-col gap-xs border-b border-light-outline pb-lg dark:border-dark-outline'>
                <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                    Plasma Addons
                </h1>
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    Modules that add features to this panel.
                </p>
            </header>

            <PanelEmpty
                icon={Package}
                title='No addons available'
                description='Addons for this panel will be listed here.'
            />
        </div>
    );
}
