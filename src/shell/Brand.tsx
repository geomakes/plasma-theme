import type { LayoutBrand } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { useBrandLogo } from '../core/brandLogo';
import { PlasmaMark } from '../ui/PlasmaMark';
import { PanelLink } from '../core/panelHost';

const FALLBACK_BRAND_NAME = 'Plasma';

export interface BrandProps {
    readonly brand: LayoutBrand;
    /** The administrator's site name, which wins over the panel name when set. */
    readonly siteName: string | null;
    /** Draw only the mark, without the wordmark, for the floating rail and the bottom dock. */
    readonly compact?: boolean;
}

function brandName(brand: LayoutBrand, siteName: string | null): string {
    const configured = siteName?.trim() ?? '';
    if (configured !== '') return configured;

    const panelName = brand.name.trim();

    return panelName === '' ? FALLBACK_BRAND_NAME : panelName;
}

/**
 * The Stitch wordmark: the Plasma mark and the brand name, or the logo uploaded for the
 * current scheme (else the panel's own logo). The whole wordmark
 * links to the dashboard, so it is the shell's home link in every area.
 */
export function Brand({ brand, siteName, compact = false }: BrandProps) {
    const { t } = useT('shell');
    const name = brandName(brand, siteName);
    const { url: logo, onError } = useBrandLogo(brand.logoUrl);

    return (
        <PanelLink
            destination={{ to: '/' }}
            aria-label={t('brand_home', { name })}
            {...(compact ? { title: name } : {})}
            className='flex min-w-0 items-center gap-md rounded-sm no-underline transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary'
        >
            {logo !== null ? (
                <img
                    src={logo}
                    alt=''
                    onError={onError}
                    // A fixed height: an SVG without a size of its own has none to give.
                    className={
                        compact ? 'h-8 w-auto max-w-full object-contain' : 'h-8 w-auto max-w-[12rem] object-contain'
                    }
                />
            ) : (
                <>
                    <PlasmaMark />
                    {compact ? null : (
                        <span className='truncate font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface'>
                            {name}
                        </span>
                    )}
                </>
            )}
        </PanelLink>
    );
}
