import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
    availableProviders,
    clearOAuthReturn,
    fetchOAuthIdentities,
    oauthLinkPath,
    parseOAuthIdentities,
    readOAuthReturn,
    unlinkOAuthIdentity,
    useOAuthIdentities,
    useUnlinkOAuthIdentity,
    type OAuthIdentities,
} from './oauthApi';

const request = vi.hoisted(() => ({ getJson: vi.fn(), sendWithoutBody: vi.fn() }));

vi.mock('../core/api/request', () => ({
    getJson: request.getJson,
    sendWithoutBody: request.sendWithoutBody,
}));

const DISCORD = {
    id: 2,
    name: 'Discord',
    provider_key: 'discord',
    provider_type: 'discord',
    icon: 'discord',
    button_colour: '#5865F2',
};

const GOOGLE = {
    id: 3,
    name: 'Google',
    provider_key: 'google',
    provider_type: 'google',
    icon: 'google',
    button_colour: '#4285F4',
};

const payload: OAuthIdentities = {
    data: [
        {
            id: 9,
            provider: DISCORD,
            provider_email: 'alex@discord.test',
            provider_name: 'Alex',
            provider_avatar: 'https://cdn.discord.test/avatar.png',
            created_at: '2026-12-18T12:00:00+00:00',
        },
    ],
    providers: [DISCORD, GOOGLE],
};

beforeEach(() => {
    request.getJson.mockReset();
    request.sendWithoutBody.mockReset();
    window.history.replaceState({}, '', '/');
});

afterEach(() => {
    window.history.replaceState({}, '', '/');
});

describe('parseOAuthIdentities', () => {
    test('accepts the documented identities + providers payload', () => {
        expect(parseOAuthIdentities(payload)).toEqual(payload);
    });

    test('accepts a deleted provider and null profile fields', () => {
        const parsed = parseOAuthIdentities({
            data: [
                {
                    id: 4,
                    provider: null,
                    provider_email: null,
                    provider_name: null,
                    provider_avatar: null,
                    created_at: null,
                },
            ],
            providers: [],
        });

        expect(parsed.data[0]?.provider).toBeNull();
    });

    test('rejects malformed payloads instead of trusting them', () => {
        expect(() => parseOAuthIdentities({ data: [{ id: 'nine' }], providers: [] })).toThrow();
        expect(() => parseOAuthIdentities({ data: [] })).toThrow();
        expect(() =>
            parseOAuthIdentities({ data: [], providers: [{ ...DISCORD, provider_key: '../evil' }] })
        ).toThrow();
    });
});

describe('availableProviders', () => {
    test('keeps only the enabled providers without a linked identity', () => {
        expect(availableProviders(payload).map((provider) => provider.provider_key)).toEqual(['google']);
    });

    test('offers every provider when the deleted provider links no identity', () => {
        const orphaned: OAuthIdentities = {
            data: [
                {
                    id: 4,
                    provider: null,
                    provider_email: null,
                    provider_name: null,
                    provider_avatar: null,
                    created_at: null,
                },
            ],
            providers: [DISCORD, GOOGLE],
        };

        expect(availableProviders(orphaned).map((provider) => provider.provider_key)).toEqual(['discord', 'google']);
    });

    test('offers nothing when every provider is linked', () => {
        expect(availableProviders({ data: payload.data, providers: [DISCORD] })).toEqual([]);
    });
});

describe('oauthLinkPath', () => {
    test('points at the extension link flow under the root prefix', () => {
        expect(oauthLinkPath(GOOGLE)).toBe('/plasma/oauth/google/link');
    });
});

describe('OAuth return parameters', () => {
    test('reads the linked flag and the failure code', () => {
        expect(readOAuthReturn('?oauth_linked=1')).toEqual({ kind: 'linked' });
        expect(readOAuthReturn('?oauth_error=denied')).toEqual({ kind: 'error', code: 'denied' });
        expect(readOAuthReturn('?other=1&oauth_error=expired')).toEqual({ kind: 'error', code: 'expired' });
    });

    test('reads nothing when neither parameter is present', () => {
        expect(readOAuthReturn('')).toBeNull();
        expect(readOAuthReturn('?oauth_linked=0')).toBeNull();
        expect(readOAuthReturn('?oauth_error=')).toBeNull();
    });

    test('clears only the OAuth parameters and keeps the rest of the URL', () => {
        window.history.replaceState({}, '', '/account/oauth?oauth_linked=1&keep=1');
        clearOAuthReturn();

        expect(window.location.pathname).toBe('/account/oauth');
        expect(window.location.search).toBe('?keep=1');
        expect(window.location.hash).toBe('');
    });

    test('leaves an unrelated URL untouched', () => {
        window.history.replaceState({}, '', '/account?section=api');
        clearOAuthReturn();

        expect(window.location.search).toBe('?section=api');
    });
});

describe('OAuth requests', () => {
    test('fetches the identities from the client extension endpoint', async () => {
        request.getJson.mockResolvedValue(payload);

        await expect(fetchOAuthIdentities()).resolves.toEqual(payload);
        expect(request.getJson).toHaveBeenCalledTimes(1);
        expect(request.getJson.mock.calls[0]?.[0]).toBe('/api/client/extensions/plasma-theme/oauth/identities');
    });

    test('deletes one identity of the extension endpoint', async () => {
        request.sendWithoutBody.mockResolvedValue(undefined);

        await unlinkOAuthIdentity(9);
        expect(request.sendWithoutBody).toHaveBeenCalledWith(
            'delete',
            '/api/client/extensions/plasma-theme/oauth/identities/9'
        );
    });
});

describe('OAuth queries', () => {
    function mount<T>(hook: () => T) {
        const client = new QueryClient();
        const wrapper = ({ children }: { readonly children: ReactNode }) =>
            createElement(QueryClientProvider, { client }, children);

        return renderHook(hook, { wrapper });
    }

    test('loads the identities once and reports a failure without repeating it', async () => {
        request.getJson.mockRejectedValueOnce(new Error('500'));
        const { result, unmount } = mount(() => useOAuthIdentities());

        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(request.getJson).toHaveBeenCalledTimes(1);

        request.getJson.mockResolvedValueOnce(payload);
        await act(async () => {
            await result.current.refetch();
        });
        await waitFor(() => expect(result.current.data).toEqual(payload));
        unmount();
    });

    test('asks for nothing while it is disabled', () => {
        const { result, unmount } = mount(() => useOAuthIdentities(false));
        expect(result.current.fetchStatus).toBe('idle');
        expect(request.getJson).not.toHaveBeenCalled();
        unmount();
    });

    test('unlinking reads the identities again', async () => {
        request.getJson.mockResolvedValueOnce(payload).mockResolvedValueOnce({ ...payload, data: [] });
        request.sendWithoutBody.mockResolvedValueOnce(undefined);
        const { result, unmount } = mount(() => ({ list: useOAuthIdentities(), unlink: useUnlinkOAuthIdentity() }));
        await waitFor(() => expect(result.current.list.data?.data).toHaveLength(1));

        await act(async () => {
            await result.current.unlink.mutateAsync(9);
        });
        expect(request.sendWithoutBody).toHaveBeenCalledWith('delete', expect.stringMatching(/oauth\/identities\/9$/));
        await waitFor(() => expect(result.current.list.data?.data).toHaveLength(0));
        expect(request.getJson).toHaveBeenCalledTimes(2);
        unmount();
    });
});
