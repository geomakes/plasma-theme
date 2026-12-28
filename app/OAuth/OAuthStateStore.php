<?php

declare(strict_types=1);

namespace Plasma\OAuth;

use Illuminate\Contracts\Session\Session;
use Illuminate\Support\Str;
use Plasma\PlasmaExtension;

/**
 * The `state` values of OAuth flows started in this browser session: random, bound to the
 * session, single use, valid for 10 minutes, at most 5 pending at once.
 */
final class OAuthStateStore
{
    public const string MODE_LOGIN = 'login';

    public const string MODE_LINK = 'link';

    private const string SESSION_KEY = PlasmaExtension::KEY_PREFIX.'_oauth_states';

    private const int TTL_SECONDS = 600;

    private const int MAX_PENDING = 5;

    public function issue(Session $session, int $providerId, string $mode, ?int $userId): string
    {
        $now = now()->getTimestamp();
        $states = array_filter($this->all($session), fn (array $state): bool => $state['expires_at'] >= $now);
        while (count($states) >= self::MAX_PENDING) {
            array_shift($states);
        }

        $state = Str::random(64);
        $states[$state] = ['provider_id' => $providerId, 'mode' => $mode, 'user_id' => $userId, 'expires_at' => $now + self::TTL_SECONDS];
        $session->put(self::SESSION_KEY, $states);

        return $state;
    }

    /**
     * Removes the state whatever happens next, then returns it if it is still valid.
     *
     * @return array{provider_id: int, mode: string, user_id: int|null, expires_at: int}
     */
    public function consume(Session $session, string $state): array
    {
        $states = $this->all($session);
        $entry = $states[$state] ?? null;
        unset($states[$state]);
        $session->put(self::SESSION_KEY, $states);

        if ($entry === null || $entry['expires_at'] < now()->getTimestamp()) {
            throw OAuthFailure::because(OAuthFailure::EXPIRED);
        }

        return $entry;
    }

    /** @return array<string, array{provider_id: int, mode: string, user_id: int|null, expires_at: int}> */
    private function all(Session $session): array
    {
        $stored = $session->get(self::SESSION_KEY);
        if (! is_array($stored)) {
            return [];
        }

        $states = [];
        foreach ($stored as $key => $value) {
            if (is_string($key) && is_array($value) && is_int($value['provider_id'] ?? null) && is_string($value['mode'] ?? null) && is_int($value['expires_at'] ?? null)) {
                $userId = $value['user_id'] ?? null;
                $states[$key] = ['provider_id' => $value['provider_id'], 'mode' => $value['mode'], 'user_id' => is_int($userId) ? $userId : null, 'expires_at' => $value['expires_at']];
            }
        }

        return $states;
    }
}
