import { useBrandLogo } from '../core/brandLogo';
import type { AuthBrand } from './authBrand';
import { cn } from '../ui/cn';
import { PlasmaMark } from '../ui/PlasmaMark';

export interface AuthWordmarkProps {
    readonly brand: AuthBrand;
    readonly className?: string;
}

/**
 * The Plasma wordmark of the design: the Plasma mark and the brand name, or the brand logo
 * instead when the panel has one. It names the site, so it is read; it is not a link, because a
 * signed-out visitor has no home page in this design.
 */
export function AuthWordmark({ brand, className }: AuthWordmarkProps) {
    const { url: logo, onError } = useBrandLogo(brand.logoUrl);

    if (logo !== null) {
        return (
            <div className={cn('flex items-center gap-md', className)} data-plasma-wordmark='logo'>
                <img
                    className='plasma-auth-wordmark-logo h-8 w-auto max-w-[180px] object-contain'
                    src={logo}
                    alt={brand.name}
                    onError={onError}
                />
            </div>
        );
    }

    return (
        <div className={cn('flex items-center gap-md', className)} data-plasma-wordmark='mark'>
            <PlasmaMark />
            <span className='font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate'>
                {brand.name}
            </span>
        </div>
    );
}
