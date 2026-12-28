import { useState } from 'react';
import { useThemeSettings } from '@pterodactyl/sdk/theme';
import { useThemeOverlay } from './themeOverlay';
import { useTheme } from './panelHost';

export interface BrandLogo {
    /** The image to draw, or null for the Plasma mark. */
    readonly url: string | null;
    /** For the image's `onError`: a file that is gone gives way to the mark instead of a hole. */
    readonly onError: () => void;
}

const uploaded = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value : null);

/**
 * The uploaded logo for the current scheme. The panel only knows one logo (`--brand-logo`, the dark
 * one); the light one is the theme's own setting. Each scheme prefers its own and takes the other's
 * when only one was uploaded.
 */
export function useBrandLogo(panelLogo: string | null): BrandLogo {
    const { scheme } = useTheme();
    const loaded = useThemeSettings<Readonly<Record<string, unknown>> | undefined>();
    const [broken, setBroken] = useState<string | null>(null);
    const dark = uploaded(panelLogo);
    const light = uploaded({ ...loaded, ...useThemeOverlay() }.logo_light);
    const candidates = scheme === 'light' ? [light, dark] : [dark, light];
    const url = candidates.find((candidate) => candidate !== null && candidate !== broken) ?? null;

    return { url, onError: () => setBroken(url) };
}
