<?php

declare(strict_types=1);

use Illuminate\Session\SessionManager;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Plasma\Models\OAuthProvider;
use Plasma\Models\UserOAuthIdentity;
use Plasma\OAuth\OAuthProviderType;
use Plasma\PlasmaExtension;
use Plasma\Settings\Setting;
use Plasma\Tests\Support\PanelModels;
use Pterodactyl\Models\User;
use Pterodactyl\Services\Extensions\ExtensionRepository;

function discordProvider(): OAuthProvider
{
    return OAuthProvider::query()->create([
        'provider_type' => OAuthProviderType::Discord,
        'provider_key' => 'discord',
        'client_id' => 'client-123',
        'client_secret' => 'discord-client-secret',
        'enabled' => true,
    ]);
}

/** @param array<string, mixed> $profile */
function fakeDiscord(array $profile): void
{
    Http::fake([
        'discord.com/api/oauth2/token' => Http::response(['access_token' => 'access-token', 'token_type' => 'Bearer']),
        'discord.com/api/users/@me' => Http::response($profile),
    ]);
}

function stateFrom(TestResponse $redirect): string
{
    parse_str((string) parse_url((string) $redirect->headers->get('Location'), PHP_URL_QUERY), $query);

    return is_string($query['state'] ?? null) ? $query['state'] : '';
}

test('the authorisation redirect carries the exact Plasma callback and a random state', function (): void {
    discordProvider();

    $redirect = $this->get('/plasma/oauth/discord')->assertRedirect();
    parse_str((string) parse_url((string) $redirect->headers->get('Location'), PHP_URL_QUERY), $query);

    expect($redirect->headers->get('Location'))->toStartWith('https://discord.com/oauth2/authorize?')
        ->and($query['redirect_uri'])->toBe(url('/plasma/oauth/discord/callback'))
        ->and($query['state'])->toBeString()->toHaveLength(64);
});

test('a state is single use', function (): void {
    discordProvider();
    $owner = PanelModels::user();
    $identity = new UserOAuthIdentity(['provider_user_id' => '555']);
    $identity->user_id = $owner->id;
    $identity->oauth_provider_id = OAuthProvider::query()->sole()->id;
    $identity->save();
    fakeDiscord(['id' => '555', 'email' => $owner->email, 'verified' => true, 'username' => 'owner']);

    $state = stateFrom($this->get('/plasma/oauth/discord'));
    $this->get('/plasma/oauth/discord/callback?state='.$state.'&code=abc')->assertRedirect('/');
    auth()->logout();

    $this->get('/plasma/oauth/discord/callback?state='.$state.'&code=abc')->assertRedirect('/auth/login?oauth_error=expired');
});

test('a state issued to another session, or older than 10 minutes, is refused', function (): void {
    discordProvider();
    fakeDiscord(['id' => '1', 'email' => 'a@example.com', 'verified' => true]);

    $state = stateFrom($this->get('/plasma/oauth/discord'));
    resolve(SessionManager::class)->flush();
    $this->get('/plasma/oauth/discord/callback?state='.$state.'&code=abc')->assertRedirect('/auth/login?oauth_error=expired');

    $state = stateFrom($this->get('/plasma/oauth/discord'));
    $this->travel(11)->minutes();
    $this->get('/plasma/oauth/discord/callback?state='.$state.'&code=abc')->assertRedirect('/auth/login?oauth_error=expired');
    Http::assertNothingSent();
});

test('signing in never links to an existing account by e-mail', function (): void {
    discordProvider();
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->set(Setting::RegistrationEnabled->value, true);
    $victim = PanelModels::user();
    fakeDiscord(['id' => '999', 'email' => $victim->email, 'verified' => true, 'username' => 'attacker']);

    $state = stateFrom($this->get('/plasma/oauth/discord'));
    $this->get('/plasma/oauth/discord/callback?state='.$state.'&code=abc')->assertRedirect('/auth/login?oauth_error=no_account');

    expect(UserOAuthIdentity::query()->count())->toBe(0);
    $this->assertGuest();
});

test('provider error text is never reflected', function (): void {
    discordProvider();

    $state = stateFrom($this->get('/plasma/oauth/discord'));
    $response = $this->get('/plasma/oauth/discord/callback?state='.$state.'&error=access_denied&error_description='.rawurlencode('<script>alert(1)</script> Call 555-SCAM'));

    $response->assertRedirect('/auth/login?oauth_error=denied');
    expect((string) $response->headers->get('Location'))->not->toContain('SCAM')->not->toContain('script');
});

test('linking is only possible from a signed-in session and an identity belongs to one account', function (): void {
    $provider = discordProvider();
    $this->get('/plasma/oauth/discord/link')->assertRedirect('/auth/login');

    $first = PanelModels::user();
    fakeDiscord(['id' => '777', 'email' => 'someone@example.com', 'verified' => true]);
    $this->actingAs($first);
    $state = stateFrom($this->get('/plasma/oauth/discord/link'));
    $this->get('/plasma/oauth/discord/callback?state='.$state.'&code=abc')->assertRedirect('/account/oauth?oauth_linked=1');
    expect(UserOAuthIdentity::query()->where('user_id', $first->id)->where('oauth_provider_id', $provider->id)->value('provider_user_id'))->toBe('777');

    $this->actingAs(PanelModels::user());
    $state = stateFrom($this->get('/plasma/oauth/discord/link'));
    $this->get('/plasma/oauth/discord/callback?state='.$state.'&code=abc')->assertRedirect('/account/oauth?oauth_error=already_linked');
});

test('the client secret is encrypted at rest, never returned, and kept on updates without a new value', function (): void {
    $admin = PanelModels::user(true);
    $created = $this->actingAs($admin)->postJson('/api/admin/extensions/plasma-theme/oauth', [
        'provider_type' => 'google', 'client_id' => 'gid', 'client_secret' => 'google-secret-value',
    ])->assertCreated();

    expect($created->getContent())->not->toContain('google-secret-value');
    $created->assertJsonPath('data.has_client_secret', true)->assertJsonPath('data.client_secret', '')
        ->assertJsonPath('data.redirect_uri', url('/plasma/oauth/google/callback'));
    $id = $created->json('data.id');
    expect(DB::table('plasma_oauth_providers')->where('id', $id)->value('client_secret'))->not->toBe('google-secret-value');

    $this->actingAs($admin)->putJson('/api/admin/extensions/plasma-theme/oauth/'.$id, ['client_id' => 'gid2', 'client_secret' => ''])->assertOk();
    expect(OAuthProvider::query()->findOrFail($id)->client_secret)->toBe('google-secret-value');

    $this->actingAs($admin)->putJson('/api/admin/extensions/plasma-theme/oauth/'.$id, ['client_secret' => 'rotated-secret'])->assertOk();
    expect(OAuthProvider::query()->findOrFail($id)->client_secret)->toBe('rotated-secret');

    $this->actingAs($admin)->putJson('/api/admin/extensions/plasma-theme/oauth/'.$id, ['redirect_uri' => 'https://evil.example/callback'])->assertUnprocessable();
});

test('non-administrators cannot manage providers and the public list exposes no credentials', function (): void {
    discordProvider();

    $this->actingAs(PanelModels::user())->getJson('/api/admin/extensions/plasma-theme/oauth')->assertForbidden();
    $public = $this->getJson('/plasma/oauth/providers')->assertOk();
    expect($public->getContent())->not->toContain('client-123')->not->toContain('discord-client-secret');
});

test('an identity can only be unlinked by its owner', function (): void {
    $provider = discordProvider();
    $owner = PanelModels::user();
    $identity = new UserOAuthIdentity(['provider_user_id' => '1']);
    $identity->user_id = $owner->id;
    $identity->oauth_provider_id = $provider->id;
    $identity->save();

    $this->actingAs(PanelModels::user())->deleteJson('/api/client/extensions/plasma-theme/oauth/identities/'.$identity->id)->assertNotFound();
    expect(UserOAuthIdentity::query()->whereKey($identity->id)->exists())->toBeTrue();
    expect(User::query()->whereKey($owner->id)->exists())->toBeTrue();
});

function startedState(string $path = '/plasma/oauth/discord'): string
{
    return stateFrom(test()->get($path));
}

function allowRegistration(): void
{
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->set(Setting::RegistrationEnabled->value, true);
}

test('with registration on, a verified profile without an account creates one that is linked and signed in', function (): void {
    allowRegistration();
    discordProvider();
    PanelModels::user()->forceFill(['username' => 'ada.lovelace'])->save();
    $avatar = str_repeat('a', 32);
    fakeDiscord(['id' => '4242', 'email' => 'Ada@Example.com', 'verified' => true, 'global_name' => 'Ada.Lovelace Byron', 'username' => 'Ada.Lovelace', 'avatar' => $avatar]);

    $this->get('/plasma/oauth/discord/callback?state='.startedState().'&code=abc')->assertRedirect('/');

    $user = User::query()->where('email', 'ada@example.com')->sole();
    $identity = UserOAuthIdentity::query()->where('user_id', $user->id)->sole();
    expect($user->root_admin)->toBeFalse()
        ->and($user->username)->toStartWith('ada.lovelace')->not->toBe('ada.lovelace')
        ->and($identity->provider_user_id)->toBe('4242')
        ->and($identity->provider_avatar)->toBe('https://cdn.discordapp.com/avatars/4242/'.$avatar.'.png?size=128');
    $this->assertAuthenticatedAs($user);
});

test('a name without usable characters still gets a valid username', function (): void {
    allowRegistration();
    discordProvider();
    fakeDiscord(['id' => '1', 'email' => 'x@example.com', 'verified' => true, 'username' => '✨✨']);

    $this->get('/plasma/oauth/discord/callback?state='.startedState().'&code=abc')->assertRedirect('/');

    $user = User::query()->where('email', 'x@example.com')->sole();
    expect($user->username)->toMatch('/^user[a-z0-9]{8}$/')->and($user->name_last)->toBe('User');
});

test('no account is created when registration is off or the e-mail is missing or unverified', function (bool $registration, array $profile): void {
    if ($registration) {
        allowRegistration();
    }

    discordProvider();
    fakeDiscord(['id' => '5', 'username' => 'nobody', ...$profile]);
    $users = User::query()->count();

    $this->get('/plasma/oauth/discord/callback?state='.startedState().'&code=abc')->assertRedirect('/auth/login?oauth_error=no_account');

    expect(User::query()->count())->toBe($users);
    $this->assertGuest();
})->with([
    'registration off' => [false, ['email' => 'new@example.com', 'verified' => true]],
    'unverified' => [true, ['email' => 'new@example.com', 'verified' => false]],
    'no e-mail' => [true, ['verified' => true]],
]);

test('a callback without a state, a code or a usable answer from the provider fails safely', function (): void {
    discordProvider();
    $this->get('/plasma/oauth/discord/callback?code=abc')->assertRedirect('/auth/login?oauth_error=expired');
    $this->get('/plasma/oauth/discord/callback?state='.startedState())->assertRedirect('/auth/login?oauth_error=failed');

    Http::fake(['discord.com/api/oauth2/token' => Http::sequence()->push(['error' => 'invalid_grant'], 400)->push(['token_type' => 'Bearer'])]);
    foreach (['refused', 'without a token'] as $answer) {
        $this->get('/plasma/oauth/discord/callback?state='.startedState().'&code=abc')->assertRedirect('/auth/login?oauth_error=failed');
    }

    $this->assertGuest();
});

test('a provider that is disabled, unknown or without a secret is unavailable', function (): void {
    $this->get('/plasma/oauth/google')->assertRedirect('/auth/login?oauth_error=unavailable');
    $provider = discordProvider();
    $provider->update(['enabled' => false]);
    $this->get('/plasma/oauth/discord')->assertRedirect('/auth/login?oauth_error=unavailable');
    $this->actingAs(PanelModels::user())->get('/plasma/oauth/discord/link')->assertRedirect('/account/oauth?oauth_error=unavailable');
});

test('only the last five sign-in attempts of a session stay open', function (): void {
    discordProvider();
    $first = startedState();
    foreach (range(1, 5) as $attempt) {
        startedState();
    }

    $this->get('/plasma/oauth/discord/callback?state='.$first.'&code=abc')->assertRedirect('/auth/login?oauth_error=expired');
});

test('a link started by one account cannot be finished by another, and signing in never switches accounts', function (): void {
    $provider = discordProvider();
    fakeDiscord(['id' => '88', 'email' => 'someone@example.com', 'verified' => true]);
    $owner = PanelModels::user();
    $this->actingAs($owner);
    $state = startedState('/plasma/oauth/discord/link');
    $this->actingAs($other = PanelModels::user());
    $this->get('/plasma/oauth/discord/callback?state='.$state.'&code=abc')->assertRedirect('/account/oauth?oauth_error=failed');
    expect(UserOAuthIdentity::query()->count())->toBe(0);

    $identity = new UserOAuthIdentity(['provider_user_id' => '88']);
    $identity->user_id = $owner->id;
    $identity->oauth_provider_id = $provider->id;
    $identity->save();
    $this->get('/plasma/oauth/discord/callback?state='.startedState().'&code=abc')->assertRedirect('/account/oauth');
    $this->assertAuthenticatedAs($other);
});

test('an account with two-step verification is not signed in by a provider alone', function (): void {
    $provider = discordProvider();
    $owner = PanelModels::user();
    $owner->forceFill(['use_totp' => true, 'totp_secret' => encrypt('SECRET')])->save();
    $identity = new UserOAuthIdentity(['provider_user_id' => '66']);
    $identity->user_id = $owner->id;
    $identity->oauth_provider_id = $provider->id;
    $identity->save();
    fakeDiscord(['id' => '66', 'email' => $owner->email, 'verified' => true]);

    $this->get('/plasma/oauth/discord/callback?state='.startedState().'&code=abc')->assertRedirect('/auth/login?oauth_error=two_factor');
    $this->assertGuest();
});

test('an avatar is kept only when it is a picture of the provider', function (string $avatar, ?string $stored): void {
    discordProvider();
    fakeDiscord(['id' => '9', 'email' => 'a@example.com', 'verified' => true, 'avatar' => $avatar]);
    $this->actingAs($user = PanelModels::user());

    $this->get('/plasma/oauth/discord/callback?state='.startedState('/plasma/oauth/discord/link').'&code=abc')->assertRedirect('/account/oauth?oauth_linked=1');

    expect(UserOAuthIdentity::query()->where('user_id', $user->id)->sole()->provider_avatar)->toBe($stored);
})->with([
    'animated' => ['a_'.str_repeat('b', 32), 'https://cdn.discordapp.com/avatars/9/a_'.str_repeat('b', 32).'.gif?size=128'],
    'not a hash' => ['../../evil', null],
]);

test('providers are listed in the order the administrator gives them, and deleting one removes its identities', function (): void {
    $this->actingAs(PanelModels::user(true));
    $uri = '/api/admin/extensions/plasma-theme/oauth';
    $discord = discordProvider();
    $google = $this->postJson($uri, ['provider_type' => 'google', 'client_id' => 'gid', 'client_secret' => 'secret', 'enabled' => false])->assertCreated()->json('data.id');

    $this->postJson($uri.'/reorder', ['providers' => [['id' => $google, 'order' => 0], ['id' => $discord->id, 'order' => 1]]])
        ->assertOk()->assertJsonPath('data.*.provider_key', ['google', 'discord']);
    $this->getJson($uri)->assertOk()->assertJsonPath('data.*.provider_key', ['google', 'discord'])->assertJsonPath('data.0.enabled', false);
    $this->putJson($uri.'/'.$google, ['provider_type' => 'google', 'enabled' => true])->assertOk()->assertJsonPath('data.enabled', true);
    $this->putJson($uri.'/'.$google, ['provider_type' => 'discord'])->assertUnprocessable();

    $identity = new UserOAuthIdentity(['provider_user_id' => '1']);
    $identity->user_id = PanelModels::user()->id;
    $identity->oauth_provider_id = $discord->id;
    $identity->save();
    $this->deleteJson($uri.'/'.$discord->id)->assertNoContent();
    expect(UserOAuthIdentity::query()->whereKey($identity->id)->exists())->toBeFalse();
});

test('an account sees its own identities and can unlink them', function (): void {
    $provider = discordProvider();
    $owner = PanelModels::user();
    $identity = new UserOAuthIdentity(['provider_user_id' => '1', 'provider_name' => 'me']);
    $identity->user_id = $owner->id;
    $identity->oauth_provider_id = $provider->id;
    $identity->save();
    $uri = '/api/client/extensions/plasma-theme/oauth/identities';

    $this->actingAs(PanelModels::user())->getJson($uri)->assertOk()->assertJsonPath('data', [])->assertJsonPath('providers.0.provider_key', 'discord');
    $this->actingAs($owner)->getJson($uri)->assertOk()->assertJsonPath('data.0.provider_name', 'me')->assertJsonPath('data.0.provider.name', 'Discord');
    $this->actingAs($owner)->deleteJson($uri.'/'.$identity->id)->assertNoContent();
    expect(UserOAuthIdentity::query()->count())->toBe(0);
});
