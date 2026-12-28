<?php

declare(strict_types=1);

namespace Plasma\Captcha;

use Closure;
use Illuminate\Http\Request;
use Override;
use Plasma\PlasmaExtension;
use Pterodactyl\Http\Middleware\VerifyReCaptcha;
use Pterodactyl\Services\Extensions\ExtensionRepository;
use Symfony\Component\HttpFoundation\Response;

/**
 * Takes the place of the panel's `recaptcha` middleware, which runs on POST /auth/login
 * before the login controller checks the password. Plasma's captcha is therefore verified
 * before the credentials: a missing or invalid token answers exactly like
 * wrong credentials and counts as a failed attempt, so the response never reveals whether
 * a password was right. The panel's own reCAPTCHA check still runs afterwards, and every
 * other route using the middleware gets only the panel's check.
 */
final class LoginCaptchaGate extends VerifyReCaptcha
{
    public function __construct(
        private readonly CaptchaVerifier $captcha,
        private readonly LoginAttempts $attempts,
        private readonly ExtensionRepository $extensions,
    ) {}

    /**
     * @param  Closure(Request): Response  $next
     * @return Response
     */
    #[Override]
    public function handle(Request $request, Closure $next): mixed
    {
        if ($this->guardsThisRequest($request) && ! $this->attempts->isLockedOut($request) && ! $this->captcha->passes($request)) {
            $this->attempts->fail($request);
        }

        return parent::handle($request, $next);
    }

    private function guardsThisRequest(Request $request): bool
    {
        return $request->isMethod('POST')
            && $request->is('auth/login')
            && $this->extensions->isAvailable(PlasmaExtension::ID)
            && $this->captcha->isEnforced();
    }
}
