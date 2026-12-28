import { z } from '../core/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clientApiPath, rootPath } from '../core/api/endpoints';
import { getJson, sendWithoutBody } from '../core/api/request';

/*
 * OAuth sign-in accounts linked to the signed-in user (the extension's own API, not the panel
 * SDK): `GET /api/client/extensions/plasma-theme/oauth/identities` returns the linked identities
 * (`data`) and the enabled providers that can be linked; `DELETE .../identities/{id}` unlinks one.
 * Linking is a full-page browser flow: `/plasma/oauth/{provider_key}/link` redirects to the provider
 * and back to `/account/oauth?oauth_linked=1` (or `/account/oauth?oauth_error=<code>` on failure).
 */

export const oauthProviderSchema = z.object({
    id: z.number().int(),
    name: z.string(),
    provider_key: z.string().regex(/^[a-z][a-z0-9-]{0,47}$/),
    provider_type: z.string(),
    icon: z.string(),
    button_colour: z.string(),
});

export type OAuthProvider = z.output<typeof oauthProviderSchema>;

export const oauthIdentitySchema = z.object({
    id: z.number().int(),
    provider: oauthProviderSchema.nullable(),
    provider_email: z.string().nullable(),
    provider_name: z.string().nullable(),
    provider_avatar: z.string().nullable(),
    created_at: z.string().nullable(),
});

export type OAuthIdentity = z.output<typeof oauthIdentitySchema>;

const oauthIdentitiesSchema = z.object({
    data: z.array(oauthIdentitySchema),
    providers: z.array(oauthProviderSchema),
});

export interface OAuthIdentities {
    readonly data: readonly OAuthIdentity[];
    readonly providers: readonly OAuthProvider[];
}

/** The linked identities and the enabled providers of this account. */
export async function fetchOAuthIdentities(): Promise<OAuthIdentities> {
    return getJson(clientApiPath('oauth/identities'), oauthIdentitiesSchema);
}

export async function unlinkOAuthIdentity(identityId: number): Promise<void> {
    await sendWithoutBody('delete', clientApiPath(`oauth/identities/${identityId}`));
}

/** Enabled providers without a linked identity in this account: the ones that can be linked. */
export function availableProviders(identities: OAuthIdentities): readonly OAuthProvider[] {
    const linked = new Set(
        identities.data
            .map((identity) => identity.provider?.id)
            .filter((providerId): providerId is number => providerId !== undefined)
    );

    return identities.providers.filter((provider) => !linked.has(provider.id));
}

/** Full-page URL of the linking flow for a provider; the browser navigates to it as a document. */
export function oauthLinkPath(provider: OAuthProvider): string {
    return rootPath(`oauth/${encodeURIComponent(provider.provider_key)}/link`);
}

export type OAuthReturn = { readonly kind: 'linked' } | { readonly kind: 'error'; readonly code: string };

/** The result an OAuth redirect brought back in `?oauth_linked=1` or `?oauth_error=<code>`. */
export function readOAuthReturn(search: string): OAuthReturn | null {
    const params = new URLSearchParams(search);

    if (params.get('oauth_linked') === '1') return { kind: 'linked' };

    const code = params.get('oauth_error');

    return code === null || code === '' ? null : { kind: 'error', code };
}

/** Removes the OAuth result parameters from the address bar, so a refresh does not repeat the notice. */
export function clearOAuthReturn(): void {
    const url = new URL(window.location.href);

    if (!url.searchParams.has('oauth_linked') && !url.searchParams.has('oauth_error')) return;

    url.searchParams.delete('oauth_linked');
    url.searchParams.delete('oauth_error');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

export const oauthQueryKeys = {
    identities: () => ['plasma', 'oauth', 'identities'] as const,
};

export function useOAuthIdentities(enabled = true) {
    return useQuery({
        queryKey: oauthQueryKeys.identities(),
        queryFn: fetchOAuthIdentities,
        enabled,
        staleTime: 30_000,
        retry: false,
    });
}

export function useUnlinkOAuthIdentity() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: unlinkOAuthIdentity,
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: oauthQueryKeys.identities() });
        },
    });
}

export function parseOAuthIdentities(payload: unknown): OAuthIdentities {
    return oauthIdentitiesSchema.parse(payload);
}
