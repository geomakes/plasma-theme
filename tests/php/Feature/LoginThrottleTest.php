<?php

declare(strict_types=1);

use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Plasma\Tests\Support\PanelModels;

/*
 * Login lockout is keyed on the submitted `user` (username or e-mail) and the client IP, not on the
 * unused `email` field: each account gets its own `user|ip` bucket, so three bad passwords for one
 * account do not lock every other account behind the same IP (panel patch
 * infra/patches/panel-login-throttle.patch).
 */
function throttleKeyFor(string $user): string
{
    return Str::transliterate(Str::lower($user).'|127.0.0.1');
}

test('failed logins are counted per account: locking one account leaves another account usable', function (): void {
    $victim = PanelModels::user();
    $other = PanelModels::user();
    RateLimiter::clear(throttleKeyFor($victim->username));
    RateLimiter::clear(throttleKeyFor($other->username));

    for ($attempt = 0; $attempt < 3; $attempt++) {
        $this->postJson('/auth/login', ['user' => $victim->username, 'password' => 'wrong-password'])->assertStatus(400);
    }

    expect(RateLimiter::attempts(throttleKeyFor($victim->username)))->toBe(3)
        // The old key ignored the username entirely (`|ip`): it must stay empty now.
        ->and(RateLimiter::attempts(Str::transliterate('|127.0.0.1')))->toBe(0);

    // The same account is now locked by the panel's lockout (429 from the login throttle trait).
    $this->postJson('/auth/login', ['user' => $victim->username, 'password' => 'password'])->assertStatus(429);

    // A different account behind the same IP still signs in.
    $this->postJson('/auth/login', ['user' => $other->username, 'password' => 'password'])->assertOk();
    $this->assertAuthenticatedAs($other);
});

test('a successful login clears that account attempts without touching another account', function (): void {
    $first = PanelModels::user();
    $second = PanelModels::user();
    RateLimiter::clear(throttleKeyFor($first->username));
    RateLimiter::clear(throttleKeyFor($second->username));

    $this->postJson('/auth/login', ['user' => $first->username, 'password' => 'wrong-password'])->assertStatus(400);
    $this->postJson('/auth/login', ['user' => $first->username, 'password' => 'wrong-password'])->assertStatus(400);
    $this->postJson('/auth/login', ['user' => $second->username, 'password' => 'wrong-password'])->assertStatus(400);

    $this->postJson('/auth/login', ['user' => $first->username, 'password' => 'password'])->assertOk();

    expect(RateLimiter::attempts(throttleKeyFor($first->username)))->toBe(0)
        ->and(RateLimiter::attempts(throttleKeyFor($second->username)))->toBe(1);
});
