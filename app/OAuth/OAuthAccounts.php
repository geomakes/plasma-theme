<?php

declare(strict_types=1);

namespace Plasma\OAuth;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Plasma\Models\OAuthProvider;
use Plasma\Models\UserOAuthIdentity;
use Plasma\Settings\PlasmaSettings;
use Plasma\Settings\Setting;
use Pterodactyl\Contracts\Users\CreatesUsers;
use Pterodactyl\Models\User;
use Pterodactyl\Rules\Username;

/**
 * Turns a verified provider profile into a panel user.
 *
 * Sign-in never links by e-mail: a profile signs in only the account it is
 * already linked to. Linking happens only from a signed-in session. Without a link, a new
 * account is created only when registration is on and no account uses the e-mail.
 */
final readonly class OAuthAccounts
{
    public function __construct(private CreatesUsers $users, private PlasmaSettings $settings) {}

    public function signIn(OAuthProvider $provider, OAuthProfile $profile): User
    {
        $identity = UserOAuthIdentity::query()
            ->where('oauth_provider_id', $provider->id)
            ->where('provider_user_id', $profile->id)
            ->first();

        if ($identity instanceof UserOAuthIdentity) {
            $identity->fill($this->details($profile))->save();

            return $identity->user;
        }

        return $this->register($provider, $profile);
    }

    public function link(User $user, OAuthProvider $provider, OAuthProfile $profile): void
    {
        $existing = UserOAuthIdentity::query()
            ->where('oauth_provider_id', $provider->id)
            ->where(fn ($query) => $query->where('provider_user_id', $profile->id)->orWhere('user_id', $user->id))
            ->get();

        foreach ($existing as $identity) {
            if ($identity->user_id !== $user->id || $identity->provider_user_id !== $profile->id) {
                throw OAuthFailure::because(OAuthFailure::ALREADY_LINKED);
            }
        }

        $identity = $existing->first() ?? new UserOAuthIdentity;
        $identity->user_id = $user->id;
        $identity->oauth_provider_id = $provider->id;
        $identity->fill([...$this->details($profile), 'provider_user_id' => $profile->id]);

        try {
            $identity->save();
        } catch (UniqueConstraintViolationException $uniqueConstraintViolationException) {
            throw OAuthFailure::because(OAuthFailure::ALREADY_LINKED, $uniqueConstraintViolationException);
        }
    }

    public function unlink(User $user, int $identityId): bool
    {
        return UserOAuthIdentity::query()->where('user_id', $user->id)->whereKey($identityId)->delete() > 0;
    }

    private function register(OAuthProvider $provider, OAuthProfile $profile): User
    {
        $email = $profile->email === null ? null : mb_strtolower($profile->email);
        if (! $this->settings->bool(Setting::RegistrationEnabled) || $email === null || ! $profile->emailVerified) {
            throw OAuthFailure::because(OAuthFailure::NO_ACCOUNT);
        }

        if (User::query()->whereRaw('LOWER(email) = ?', [$email])->exists()) {
            throw OAuthFailure::because(OAuthFailure::NO_ACCOUNT);
        }

        return DB::transaction(function () use ($provider, $profile, $email): User {
            [$first, $last] = $this->names($profile->name ?? Str::before($email, '@'));
            $user = $this->users->create([
                'email' => $email,
                'username' => $this->uniqueUsername($profile->name ?? Str::before($email, '@')),
                'name_first' => $first,
                'name_last' => $last,
                'root_admin' => false,
            ]);

            $this->link($user, $provider, $profile);

            return $user;
        });
    }

    /** @return array{provider_email: string|null, provider_name: string|null, provider_avatar: string|null} */
    private function details(OAuthProfile $profile): array
    {
        return [
            'provider_email' => $profile->email === null ? null : mb_substr($profile->email, 0, 191),
            'provider_name' => $profile->name === null ? null : mb_substr($profile->name, 0, 191),
            'provider_avatar' => $profile->avatarUrl,
        ];
    }

    /** @return array{string, string} */
    private function names(string $name): array
    {
        $parts = preg_split('/\s+/u', mb_trim($name), 2) ?: [];
        $first = mb_substr($parts[0] ?? '', 0, 191);
        $last = mb_substr($parts[1] ?? '', 0, 191);

        return [$first !== '' ? $first : 'User', $last !== '' ? $last : 'User'];
    }

    private function uniqueUsername(string $source): string
    {
        $base = mb_trim(mb_strtolower((string) preg_replace('/[^a-zA-Z0-9_.-]/', '', $source)), '._-');
        if (preg_match(Username::VALIDATION_REGEX, $base) !== 1) {
            $base = 'user'.Str::lower(Str::random(8));
        }

        $base = mb_substr($base, 0, 180);
        $username = $base;
        for ($counter = 1; User::query()->where('username', $username)->exists(); $counter++) {
            $username = $base.$counter;
        }

        return $username;
    }
}
