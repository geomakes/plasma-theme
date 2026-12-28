<?php

declare(strict_types=1);

namespace Plasma\Captcha;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Plasma\Egress\EgressException;
use Plasma\Egress\SafeHttpClient;
use Plasma\PlasmaExtension;
use Plasma\Settings\PlasmaSettings;
use Plasma\Settings\Setting;

/**
 * Verifies the captcha token a browser sends as `plasma_captcha`. Enforced only when a
 * provider, its site key and its secret key are all set. Verification attempts are rate
 * limited per client IP, and when the provider reports the hostname it must be this one.
 */
final readonly class CaptchaVerifier
{
    public const string FIELD = 'plasma_captcha';

    private const int ATTEMPTS_PER_MINUTE = 10;

    public function __construct(private PlasmaSettings $settings, private SafeHttpClient $client) {}

    public function isEnforced(): bool
    {
        return $this->endpoint() !== null
            && $this->settings->string(Setting::CaptchaSiteKey) !== ''
            && $this->settings->string(Setting::CaptchaSecretKey) !== '';
    }

    public function passes(Request $request): bool
    {
        $endpoint = $this->endpoint();
        $token = $request->input(self::FIELD);
        if ($endpoint === null || ! is_string($token) || $token === '' || mb_strlen($token) > 4096) {
            return false;
        }

        $limiterKey = PlasmaExtension::KEY_PREFIX.':captcha:'.($request->ip() ?? 'unknown');
        if (RateLimiter::tooManyAttempts($limiterKey, self::ATTEMPTS_PER_MINUTE)) {
            return false;
        }

        RateLimiter::hit($limiterKey, 60);

        try {
            $result = $this->client->postFormJson($endpoint, array_filter([
                'secret' => $this->settings->string(Setting::CaptchaSecretKey),
                'response' => $token,
                'remoteip' => $request->ip() ?? '',
            ], fn (string $value): bool => $value !== ''));
        } catch (EgressException) {
            return false;
        }

        $hostname = $result['hostname'] ?? null;

        return ($result['success'] ?? false) === true && (! is_string($hostname) || $hostname === $request->getHost());
    }

    private function endpoint(): ?string
    {
        return match ($this->settings->string(Setting::CaptchaProvider)) {
            'cloudflare_turnstile' => 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
            'hcaptcha' => 'https://api.hcaptcha.com/siteverify',
            'google_recaptcha' => 'https://www.google.com/recaptcha/api/siteverify',
            default => null,
        };
    }
}
