<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Root;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\Unauthenticated;
use Plasma\Captcha\CaptchaVerifier;
use Plasma\Settings\PlasmaSettings;
use Plasma\Settings\Setting;
use Pterodactyl\Actions\Users\CreateUser;
use Pterodactyl\Contracts\Users\CreatesUsers;
use Pterodactyl\Models\User;
use Pterodactyl\Rules\Username;

/**
 * Public self-registration (when enabled). The captcha is checked before anything else, and
 * the answer for an e-mail or username already in use is the same as for a new account, so
 * the endpoint cannot be used to discover accounts.
 */
#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class RegisterController
{
    public const string MESSAGE = 'If these details can be used, your account has been created and you can sign in.';

    public function __construct(
        private CreatesUsers $users,
        private CaptchaVerifier $captcha,
        private PlasmaSettings $settings,
    ) {}

    #[Unauthenticated]
    #[Endpoint('Register an account', 'Rate limited to 5 requests per minute per IP. Requires the XSRF token of the browser session.')]
    #[BodyParam('email', 'string', example: 'new@example.com')]
    #[BodyParam('username', 'string', example: 'newuser')]
    #[BodyParam('name_first', 'string', example: 'New')]
    #[BodyParam('name_last', 'string', example: 'User')]
    #[BodyParam('password', 'string', example: 'correct-horse-battery-staple')]
    #[BodyParam('password_confirmation', 'string', example: 'correct-horse-battery-staple')]
    #[BodyParam('plasma_captcha', 'string', 'Captcha token, required when a captcha is configured.', required: false)]
    #[Response(['message' => self::MESSAGE], 201)]
    public function store(Request $request): JsonResponse
    {
        abort_unless($this->settings->bool(Setting::RegistrationEnabled), JsonResponse::HTTP_NOT_FOUND);

        if ($this->captcha->isEnforced() && ! $this->captcha->passes($request)) {
            throw ValidationException::withMessages([CaptchaVerifier::FIELD => 'The captcha check failed. Please try again.']);
        }

        /** @var array{email: string, username: string, name_first: string, name_last: string, password: string} $data */
        $data = $request->validate([
            'email' => ['required', 'string', 'email:strict', 'max:191'],
            'username' => ['required', 'string', 'between:3,191', new Username],
            'name_first' => ['required', 'string', 'between:1,191'],
            'name_last' => ['required', 'string', 'between:1,191'],
            'password' => ['required', 'confirmed', 'max:191', ...CreateUser::passwordRules()],
        ]);

        $taken = User::query()
            ->whereRaw('LOWER(email) = ?', [mb_strtolower($data['email'])])
            ->orWhereRaw('LOWER(username) = ?', [mb_strtolower($data['username'])])
            ->exists();

        if (! $taken) {
            $this->users->create([
                'email' => $data['email'],
                'username' => $data['username'],
                'name_first' => $data['name_first'],
                'name_last' => $data['name_last'],
                'password' => $data['password'],
                'root_admin' => false,
            ]);
        }

        return new JsonResponse(['message' => self::MESSAGE], JsonResponse::HTTP_CREATED);
    }
}
