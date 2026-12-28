<?php

declare(strict_types=1);

namespace Plasma\OAuth;

use Plasma\Egress\EgressException;
use Plasma\Egress\JsonPayload;
use Plasma\Egress\SafeHttpClient;
use Plasma\Models\OAuthProvider;
use Plasma\Security\UrlPolicy;

/** Exchanges an authorisation code for a token and reads the profile it grants. */
final readonly class OAuthProfileFetcher
{
    public function __construct(private SafeHttpClient $client) {}

    public function fetch(OAuthProvider $provider, string $code): OAuthProfile
    {
        $type = $provider->provider_type;

        try {
            $token = $this->client->postFormJson($type->tokenUrl(), [
                'grant_type' => 'authorization_code',
                'client_id' => $provider->client_id,
                'client_secret' => $provider->client_secret ?? '',
                'redirect_uri' => $provider->callbackUrl(),
                'code' => $code,
            ]);
            $accessToken = JsonPayload::text($token, 'access_token') ?? throw OAuthFailure::because(OAuthFailure::FAILED);
            $profile = $this->client->getJson($type->profileUrl(), [], $accessToken);
        } catch (EgressException $egressException) {
            throw OAuthFailure::because(OAuthFailure::FAILED, $egressException);
        }

        $id = JsonPayload::text($profile, $type->idField()) ?? throw OAuthFailure::because(OAuthFailure::FAILED);

        return new OAuthProfile(
            id: $id,
            email: JsonPayload::text($profile, 'email'),
            emailVerified: ($profile[$type->emailVerifiedField()] ?? null) === true,
            name: JsonPayload::text($profile, ...$type->nameFields()),
            avatarUrl: $this->avatar($type, $id, $profile),
        );
    }

    /** @param array<array-key, mixed> $profile */
    private function avatar(OAuthProviderType $type, string $id, array $profile): ?string
    {
        $avatar = JsonPayload::text($profile, $type === OAuthProviderType::Discord ? 'avatar' : 'picture');
        if ($avatar === null) {
            return null;
        }

        if ($type === OAuthProviderType::Discord) {
            if (preg_match('/^(a_)?[a-f0-9]{32}$/', $avatar) !== 1 || ! ctype_digit($id)) {
                return null;
            }

            $avatar = sprintf('https://cdn.discordapp.com/avatars/%s/%s.%s?size=128', $id, $avatar, str_starts_with($avatar, 'a_') ? 'gif' : 'png');
        }

        return str_starts_with($avatar, 'https://') && UrlPolicy::isNavigable($avatar) && mb_strlen($avatar) <= 2048 ? $avatar : null;
    }
}
