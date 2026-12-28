<?php

declare(strict_types=1);

namespace Plasma\Captcha;

use Illuminate\Auth\Events\Failed;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Traits\Helpers\ThrottlesLogins;

/**
 * The panel's own login throttle (same keys, limits and failure event as the core login
 * controller), so a failed captcha counts exactly like a wrong password.
 */
final class LoginAttempts
{
    use ThrottlesLogins;

    public function isLockedOut(Request $request): bool
    {
        return $this->hasTooManyLoginAttempts($request);
    }

    /** Records a failed attempt and answers exactly like wrong credentials. */
    public function fail(Request $request): never
    {
        $this->incrementLoginAttempts($request);
        $login = $request->string('user')->toString();
        Event::dispatch(new Failed('auth', null, [str_contains($login, '@') ? 'email' : 'username' => $login]));

        throw new DisplayException(trans('auth.failed'));
    }
}
