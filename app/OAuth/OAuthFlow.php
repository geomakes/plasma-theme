<?php

declare(strict_types=1);

namespace Plasma\OAuth;

use Illuminate\Contracts\Session\Session;
use Plasma\Models\OAuthProvider;
use Pterodactyl\Models\User;

/** Starts and finishes provider round trips (authorisation code flow). */
final readonly class OAuthFlow
{
    public function __construct(
        private OAuthStateStore $states,
        private OAuthProfileFetcher $profiles,
        private OAuthAccounts $accounts,
    ) {}

    /** The provider authorisation URL for a new flow. */
    public function start(Session $session, string $providerKey, string $mode, ?User $user): string
    {
        $provider = $this->enabledProvider($providerKey);
        $state = $this->states->issue($session, $provider->id, $mode, $user?->id);

        return $provider->provider_type->authorizationUrl().'?'.http_build_query([
            'client_id' => $provider->client_id,
            'redirect_uri' => $provider->callbackUrl(),
            'response_type' => 'code',
            'scope' => $provider->provider_type->scopes(),
            'state' => $state,
        ], '', '&', PHP_QUERY_RFC3986);
    }

    /**
     * Validates the callback and returns the user to sign in, or null after linking the
     * profile to the signed-in user.
     *
     * @param  array<mixed>  $query
     */
    public function finish(Session $session, string $providerKey, array $query, ?User $user): ?User
    {
        $stateValue = $query['state'] ?? null;
        if (! is_string($stateValue) || $stateValue === '') {
            throw OAuthFailure::because(OAuthFailure::EXPIRED);
        }

        // Consumed before anything else, so a state can never be replayed.
        $state = $this->states->consume($session, $stateValue);
        if (isset($query['error'])) {
            throw OAuthFailure::because(OAuthFailure::DENIED);
        }

        $provider = $this->enabledProvider($providerKey);
        $code = $query['code'] ?? null;
        if ($state['provider_id'] !== $provider->id || ! is_string($code) || $code === '' || mb_strlen($code) > 2048) {
            throw OAuthFailure::because(OAuthFailure::FAILED);
        }

        if ($state['mode'] === OAuthStateStore::MODE_LINK) {
            if (! $user instanceof User || $state['user_id'] !== $user->id) {
                throw OAuthFailure::because(OAuthFailure::FAILED);
            }

            $this->accounts->link($user, $provider, $this->profiles->fetch($provider, $code));

            return null;
        }

        return $this->accounts->signIn($provider, $this->profiles->fetch($provider, $code));
    }

    private function enabledProvider(string $providerKey): OAuthProvider
    {
        $provider = OAuthProvider::query()->where('provider_key', $providerKey)->where('enabled', true)->first();
        if (! $provider instanceof OAuthProvider || ! $provider->hasClientSecret()) {
            throw OAuthFailure::because(OAuthFailure::UNAVAILABLE);
        }

        return $provider;
    }
}
