<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Admin;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\Models\OAuthProvider;
use Plasma\OAuth\OAuthProviders;
use Plasma\OAuth\OAuthProviderType;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class OAuthProviderController
{
    private const array EXAMPLE = [
        'id' => 1, 'name' => 'Discord', 'provider_key' => 'discord', 'provider_type' => 'discord', 'icon' => 'discord',
        'button_colour' => '#5865F2', 'client_id' => '123456789012345678', 'client_secret' => '', 'has_client_secret' => true,
        'redirect_uri' => 'https://panel.example.com/plasma/oauth/discord/callback', 'enabled' => true, 'order' => 0,
    ];

    public function __construct(private OAuthProviders $providers) {}

    #[Endpoint('List OAuth providers (admin)', 'The client secret is never returned; `has_client_secret` tells whether one is stored. `redirect_uri` is the exact callback to register at the provider.')]
    #[Response(['data' => [self::EXAMPLE]])]
    public function index(): JsonResponse
    {
        return new JsonResponse(['data' => $this->providers->adminList()]);
    }

    #[Endpoint('Add an OAuth provider', 'One provider per type (discord, google).')]
    #[Response(['data' => self::EXAMPLE], 201)]
    public function store(Request $request): JsonResponse
    {
        /** @var array{provider_type: string, client_id: string, client_secret: string, enabled?: bool} $data */
        $data = $request->validate($this->rules(null));

        return new JsonResponse(['data' => $this->providers->presentAdmin($this->providers->create($data))], JsonResponse::HTTP_CREATED);
    }

    #[Endpoint('Update an OAuth provider', 'An empty or missing client_secret keeps the stored secret; a new value replaces (rotates) it.')]
    #[Response(['data' => self::EXAMPLE])]
    public function update(Request $request, OAuthProvider $oauthProvider): JsonResponse
    {
        /** @var array{provider_type?: string, client_id?: string, client_secret?: string|null, enabled?: bool} $data */
        $data = $request->validate($this->rules($oauthProvider));

        return new JsonResponse(['data' => $this->providers->presentAdmin($this->providers->update($oauthProvider, $data))]);
    }

    #[Endpoint('Delete an OAuth provider', 'Linked identities are deleted with it.')]
    #[Response(null, 204)]
    public function destroy(OAuthProvider $oauthProvider): JsonResponse
    {
        $oauthProvider->delete();

        return new JsonResponse(null, JsonResponse::HTTP_NO_CONTENT);
    }

    #[Endpoint('Reorder OAuth providers')]
    #[BodyParam('providers', 'object[]', 'Pairs of provider id and order.', example: [['id' => 1, 'order' => 0]])]
    #[Response(['data' => [self::EXAMPLE]])]
    public function reorder(Request $request): JsonResponse
    {
        /** @var array{providers: list<array{id: int, order: int}>} $data */
        $data = $request->validate([
            'providers' => ['required', 'array', 'max:20'],
            'providers.*.id' => ['required', 'integer', Rule::exists(OAuthProvider::class, 'id')],
            'providers.*.order' => ['required', 'integer', 'min:0', 'max:1000'],
        ]);

        $this->providers->reorder(array_map(fn (array $item): array => ['id' => (int) $item['id'], 'order' => (int) $item['order']], $data['providers']));

        return new JsonResponse(['data' => $this->providers->adminList()]);
    }

    /** @return array<string, list<mixed>> */
    private function rules(?OAuthProvider $provider): array
    {
        $unique = Rule::unique(OAuthProvider::class, 'provider_type');
        $types = array_map(fn (OAuthProviderType $type): string => $type->value, OAuthProviderType::cases());

        return [
            'provider_type' => [$provider instanceof OAuthProvider ? 'sometimes' : 'required', 'string', Rule::in($types), $provider instanceof OAuthProvider ? $unique->ignore($provider->id) : $unique],
            'client_id' => [$provider instanceof OAuthProvider ? 'sometimes' : 'required', 'string', 'max:2048'],
            'client_secret' => [$provider instanceof OAuthProvider ? 'nullable' : 'required', 'string', 'max:2048'],
            // The callback is fixed (/plasma/oauth/{key}/callback); a submitted value must be exactly it.
            'redirect_uri' => ['sometimes', 'nullable', 'string', Rule::in(array_map(OAuthProvider::callbackUrlFor(...), OAuthProviderType::cases()))],
            'enabled' => ['sometimes', 'boolean'],
        ];
    }
}
