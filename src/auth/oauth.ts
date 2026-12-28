import { useQuery } from '@tanstack/react-query';
import { z } from '../core/zod';
import { rootPath } from '../core/api/endpoints';

/*
 * Public OAuth sign-in providers (`GET /plasma/oauth/providers`, OAuthController::providers). The
 * response carries presentation extras (colour, icon) this theme does not use: buttons stay neutral
 * so the one accent remains the primary action. Only the name and the key in the redirect URL matter.
 */

const oauthProviderSchema = z.object({
    name: z.string().min(1),
    provider_key: z.string().regex(/^[a-z][a-z0-9-]{0,47}$/),
});

export const oauthProvidersSchema = z.object({
    data: z.array(oauthProviderSchema),
});

export type OAuthProvider = z.output<typeof oauthProviderSchema>;

export async function fetchOAuthProviders(signal?: AbortSignal): Promise<readonly OAuthProvider[]> {
    const response = await fetch(rootPath('oauth/providers'), {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
        ...(signal === undefined ? {} : { signal }),
    });

    if (!response.ok) {
        throw new Error(`The sign-in providers request failed with status ${response.status}.`);
    }

    const payload: unknown = await response.json();

    return oauthProvidersSchema.parse(payload).data;
}

export const OAUTH_PROVIDERS_QUERY_KEY = ['plasma', 'oauth-providers'] as const;

/** The providers; a failed request only leaves the optional buttons out. */
export function useOAuthProviders() {
    return useQuery({
        queryKey: OAUTH_PROVIDERS_QUERY_KEY,
        queryFn: ({ signal }) => fetchOAuthProviders(signal),
        retry: false,
    });
}

/** Where a provider button sends the browser: the public OAuth start route. */
export function oauthStartPath(provider: OAuthProvider): string {
    return rootPath(`oauth/${encodeURIComponent(provider.provider_key)}`);
}
