<?php

declare(strict_types=1);

namespace Plasma\OAuth;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Plasma\Models\OAuthProvider;
use Plasma\Models\UserOAuthIdentity;

/**
 * Administration and presentation of identity providers. The client secret is write-only:
 * it is never returned, and an update without a new secret keeps the stored one (rotation =
 * submitting a new secret).
 */
final class OAuthProviders
{
    /** @return list<array<string, mixed>> */
    public function publicList(): array
    {
        return array_values($this->ordered(true)->map($this->presentPublic(...))->all());
    }

    /** @return list<array<string, mixed>> */
    public function adminList(): array
    {
        return array_values($this->ordered(false)->map($this->presentAdmin(...))->all());
    }

    /** @param array{provider_type: string, client_id: string, client_secret: string, enabled?: bool} $data */
    public function create(array $data): OAuthProvider
    {
        $type = OAuthProviderType::from($data['provider_type']);
        $maxOrder = OAuthProvider::query()->max('order');

        return OAuthProvider::query()->create([
            'provider_type' => $type,
            'provider_key' => $type->key(),
            'client_id' => mb_trim($data['client_id']),
            'client_secret' => mb_trim($data['client_secret']),
            'enabled' => $data['enabled'] ?? true,
            'order' => is_numeric($maxOrder) ? (int) $maxOrder + 1 : 0,
        ]);
    }

    /** @param array{provider_type?: string, client_id?: string, client_secret?: string|null, enabled?: bool} $data */
    public function update(OAuthProvider $provider, array $data): OAuthProvider
    {
        if (isset($data['provider_type'])) {
            $type = OAuthProviderType::from($data['provider_type']);
            $provider->provider_type = $type;
            $provider->provider_key = $type->key();
        }

        if (isset($data['client_id'])) {
            $provider->client_id = mb_trim($data['client_id']);
        }

        $secret = isset($data['client_secret']) ? mb_trim($data['client_secret']) : '';
        if ($secret !== '') {
            $provider->client_secret = $secret;
        }

        if (isset($data['enabled'])) {
            $provider->enabled = $data['enabled'];
        }

        $provider->save();

        return $provider->refresh();
    }

    /** @param list<array{id: int, order: int}> $orders */
    public function reorder(array $orders): void
    {
        DB::transaction(function () use ($orders): void {
            foreach ($orders as $item) {
                OAuthProvider::query()->whereKey($item['id'])->update(['order' => $item['order']]);
            }
        });
    }

    /** @return array<string, mixed> */
    public function presentPublic(OAuthProvider $provider): array
    {
        return [
            'id' => $provider->id,
            'name' => $provider->provider_type->label(),
            'provider_key' => $provider->provider_key,
            'provider_type' => $provider->provider_type->value,
            'icon' => $provider->provider_type->icon(),
            'button_colour' => $provider->provider_type->buttonColour(),
        ];
    }

    /** @return array<string, mixed> */
    public function presentAdmin(OAuthProvider $provider): array
    {
        return [
            ...$this->presentPublic($provider),
            'client_id' => $provider->client_id,
            'client_secret' => '',
            'has_client_secret' => $provider->hasClientSecret(),
            'redirect_uri' => $provider->callbackUrl(),
            'enabled' => $provider->enabled,
            'order' => $provider->order,
        ];
    }

    /** @return array<string, mixed> */
    public function presentIdentity(UserOAuthIdentity $identity): array
    {
        return [
            'id' => $identity->id,
            'provider' => $identity->provider instanceof OAuthProvider ? $this->presentPublic($identity->provider) : null,
            'provider_email' => $identity->provider_email,
            'provider_name' => $identity->provider_name,
            'provider_avatar' => $identity->provider_avatar,
            'created_at' => $identity->created_at?->toIso8601String(),
        ];
    }

    /** @return Collection<int, OAuthProvider> */
    private function ordered(bool $enabledOnly): Collection
    {
        return OAuthProvider::query()
            ->when($enabledOnly, fn ($query) => $query->where('enabled', true))
            ->orderBy('order')
            ->orderBy('provider_type')
            ->get();
    }
}
