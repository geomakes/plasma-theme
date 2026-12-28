<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Plasma\Http\Controllers\Root\RegisterController;
use Plasma\PlasmaExtension;
use Plasma\Settings\Setting;
use Plasma\Tests\Support\PanelModels;
use Pterodactyl\Models\User;
use Pterodactyl\Services\Extensions\ExtensionRepository;

const TURNSTILE = 'challenges.cloudflare.com/turnstile/v0/siteverify';

function enableCaptcha(): void
{
    $settings = resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID);
    $settings->setMany([Setting::CaptchaProvider->value => 'cloudflare_turnstile', Setting::CaptchaSiteKey->value => 'site-key']);
    $settings->setSecret(Setting::CaptchaSecretKey->value, 'captcha-secret');
}

/** @return array<string, string> */
function registration(array $overrides = []): array
{
    return [
        'email' => 'new-user@example.com',
        'username' => 'newuser',
        'name_first' => 'New',
        'name_last' => 'User',
        'password' => 'Correct-Horse-Battery-9',
        'password_confirmation' => 'Correct-Horse-Battery-9',
        ...$overrides,
    ];
}

test('with captcha enforced, a correct password without a valid token answers exactly like a wrong password and counts as a failed attempt', function (): void {
    enableCaptcha();
    $user = PanelModels::user();
    Http::fake([TURNSTILE => Http::response(['success' => false])]);
    // Panel patch (panel-login-throttle.patch): the login throttle is keyed on the posted `user` (not the unused
    // `email` field), so each account has its own `user|ip` bucket instead of the shared `|ip`.
    $throttleKey = Str::transliterate(Str::lower($user->username).'|127.0.0.1');
    RateLimiter::clear($throttleKey);
    // Production bodies: with debug on, the error body also carries a stack trace.
    config(['app.debug' => false]);

    $right = $this->postJson('/auth/login', ['user' => $user->username, 'password' => 'password']);
    $wrong = $this->postJson('/auth/login', ['user' => $user->username, 'password' => 'not-the-password']);
    $badToken = $this->postJson('/auth/login', ['user' => $user->username, 'password' => 'password', 'plasma_captcha' => 'forged']);

    expect($right->status())->toBe(400)
        ->and($right->getContent())->toBe($wrong->getContent())
        ->and($badToken->getContent())->toBe($wrong->getContent())
        ->and($right->json('errors.0.detail'))->toBe(trans('auth.failed'))
        ->and(RateLimiter::attempts($throttleKey))->toBe(3);
    $this->assertGuest();
});

test('the captcha is verified before the password is checked', function (): void {
    enableCaptcha();
    $user = PanelModels::user();
    Http::fake([TURNSTILE => Http::response(['success' => true])]);

    $this->postJson('/auth/login', ['user' => $user->username, 'password' => 'wrong-password', 'plasma_captcha' => 'token'])->assertStatus(400);

    Http::assertSent(fn ($request): bool => str_contains($request->url(), TURNSTILE) && $request['response'] === 'token' && $request['secret'] === 'captcha-secret');
});

test('a valid captcha and the right password sign in', function (): void {
    enableCaptcha();
    $user = PanelModels::user();
    Http::fake([TURNSTILE => Http::response(['success' => true])]);

    $this->postJson('/auth/login', ['user' => $user->username, 'password' => 'password', 'plasma_captcha' => 'token'])->assertOk()->assertJsonPath('data.complete', true);
});

test('a captcha reported for another hostname is refused', function (): void {
    enableCaptcha();
    $user = PanelModels::user();
    Http::fake([TURNSTILE => Http::response(['success' => true, 'hostname' => 'evil.example'])]);

    $this->postJson('/auth/login', ['user' => $user->username, 'password' => 'password', 'plasma_captcha' => 'token'])->assertStatus(400);
    $this->assertGuest();
});

test('without a secret key the captcha is not enforced', function (): void {
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->setMany([Setting::CaptchaProvider->value => 'hcaptcha', Setting::CaptchaSiteKey->value => 'site-key']);
    $user = PanelModels::user();
    Http::fake();

    $this->postJson('/auth/login', ['user' => $user->username, 'password' => 'password'])->assertOk();
    Http::assertNothingSent();
});

test('registration is unavailable while turned off', function (): void {
    $this->postJson('/plasma/register', registration())->assertNotFound();
    expect(User::query()->where('email', 'new-user@example.com')->exists())->toBeFalse();
});

test('registration checks the captcha before anything else', function (): void {
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->set(Setting::RegistrationEnabled->value, true);
    enableCaptcha();
    Http::fake([TURNSTILE => Http::response(['success' => false])]);

    $this->postJson('/plasma/register', registration(['email' => 'not-an-email']))->assertUnprocessable()
        ->assertJsonCount(1, 'errors')
        ->assertJsonPath('errors.0.meta.source_field', 'plasma_captcha')
        ->assertJsonPath('errors.0.detail', 'The captcha check failed. Please try again.');
    expect(User::query()->where('username', 'newuser')->exists())->toBeFalse();
});

test('registration creates a non-admin account and gives the same answer for taken e-mails and usernames', function (): void {
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->set(Setting::RegistrationEnabled->value, true);
    $existing = PanelModels::user();

    $created = $this->postJson('/plasma/register', registration(['root_admin' => true]))->assertCreated();
    $takenEmail = $this->postJson('/plasma/register', registration(['email' => mb_strtoupper($existing->email), 'username' => 'another']))->assertCreated();
    $takenName = $this->postJson('/plasma/register', registration(['email' => 'other@example.com', 'username' => $existing->username]))->assertCreated();

    expect($created->json())->toBe(['message' => RegisterController::MESSAGE])
        ->and($takenEmail->json())->toBe($created->json())
        ->and($takenName->json())->toBe($created->json())
        ->and(User::query()->where('email', 'new-user@example.com')->sole()->root_admin)->toBeFalse()
        ->and(User::query()->whereIn('username', ['another'])->exists())->toBeFalse()
        ->and(User::query()->where('email', 'other@example.com')->exists())->toBeFalse();
});

test('registration is rate limited per client', function (): void {
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->set(Setting::RegistrationEnabled->value, true);

    foreach (range(1, 5) as $attempt) {
        $this->postJson('/plasma/register', registration(['email' => 'bad']))->assertUnprocessable();
    }

    $this->postJson('/plasma/register', registration())->assertTooManyRequests();
    expect(User::query()->where('email', 'new-user@example.com')->exists())->toBeFalse();
});

test('every captcha provider is asked at its own address and an unreachable one never lets a login through', function (string $provider, string $endpoint): void {
    enableCaptcha();
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->set(Setting::CaptchaProvider->value, $provider);
    $user = PanelModels::user();
    $login = ['user' => $user->username, 'password' => 'password', 'plasma_captcha' => 'token'];
    Http::fake([$endpoint => Http::sequence()->push('down', 503)->push(['success' => true, 'hostname' => 'another-site.example'])->push(['success' => true])]);

    $this->postJson('/auth/login', $login)->assertStatus(400);
    $this->postJson('/auth/login', $login)->assertStatus(400);
    $this->assertGuest();
    $this->postJson('/auth/login', $login)->assertOk();
    $this->assertAuthenticatedAs($user);
    Http::assertSentCount(3);
})->with([
    ['hcaptcha', 'api.hcaptcha.com/siteverify'],
    ['google_recaptcha', 'www.google.com/recaptcha/api/siteverify'],
]);
