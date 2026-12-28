import { createContext, useContext } from 'react';
import type { LayoutBrand } from '@pterodactyl/sdk/theme';
import { useRawProviderConfig } from '../core/configStore';

/**
 * The brand as the signed-out screens show it. `layout.auth` receives `model.brand` (panel site name
 * and logo) and publishes it here, so the lazy login page can draw the same wordmark; the theme's
 * optional `site_name` setting still wins when it is delivered to a signed-in page. Reading the raw
 * config keeps zod out of the eager layout.
 */
export const FALLBACK_BRAND_NAME = 'Plasma';

export interface AuthBrand {
    readonly name: string;
    readonly logoUrl: string | null;
}

/** Null until `layout.auth` renders; a page rendered alone falls back to the config and "Plasma". */
export const AuthBrandContext = createContext<LayoutBrand | null>(null);

function siteNameFromConfig(raw: Readonly<Record<string, unknown>>): string | null {
    const value = raw.site_name;

    return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

export function resolveAuthBrand(brand: LayoutBrand | null, raw: Readonly<Record<string, unknown>>): AuthBrand {
    const siteName = siteNameFromConfig(raw);
    const panelName = brand === null ? '' : brand.name.trim();
    const name = siteName ?? (panelName === '' ? FALLBACK_BRAND_NAME : panelName);

    return { name, logoUrl: brand?.logoUrl ?? null };
}

export function useAuthBrand(): AuthBrand {
    return resolveAuthBrand(useContext(AuthBrandContext), useRawProviderConfig());
}
