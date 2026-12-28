<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Client;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\Models\UserOAuthIdentity;
use Plasma\OAuth\OAuthAccounts;
use Plasma\OAuth\OAuthProviders;
use Pterodactyl\Models\User;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class OAuthIdentityController
{
    public function __construct(private OAuthProviders $providers, private OAuthAccounts $accounts) {}

    #[Endpoint('List my linked sign-in accounts', 'Own identities plus the enabled providers that can be linked.')]
    #[Response(['data' => [['id' => 3, 'provider' => ['id' => 1, 'name' => 'Discord', 'provider_key' => 'discord', 'provider_type' => 'discord', 'icon' => 'discord', 'button_colour' => '#5865F2'], 'provider_email' => 'me@example.com', 'provider_name' => 'me', 'provider_avatar' => null, 'created_at' => '2026-12-18T12:00:00+00:00']], 'providers' => [['id' => 1, 'name' => 'Discord', 'provider_key' => 'discord', 'provider_type' => 'discord', 'icon' => 'discord', 'button_colour' => '#5865F2']]])]
    public function index(Request $request): JsonResponse
    {
        $identities = UserOAuthIdentity::query()->with('provider')->where('user_id', $this->user($request)->id)->orderBy('id')->get();

        return new JsonResponse([
            'data' => $identities->map($this->providers->presentIdentity(...))->values()->all(),
            'providers' => $this->providers->publicList(),
        ]);
    }

    #[Endpoint('Unlink one of my sign-in accounts')]
    #[Response(null, 204)]
    public function destroy(Request $request, int $identity): JsonResponse
    {
        abort_unless($this->accounts->unlink($this->user($request), $identity), JsonResponse::HTTP_NOT_FOUND);

        return new JsonResponse(null, JsonResponse::HTTP_NO_CONTENT);
    }

    private function user(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User, JsonResponse::HTTP_UNAUTHORIZED);

        return $user;
    }
}
