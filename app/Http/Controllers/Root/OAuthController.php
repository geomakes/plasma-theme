<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Root;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\Unauthenticated;
use Plasma\OAuth\OAuthFailure;
use Plasma\OAuth\OAuthFlow;
use Plasma\OAuth\OAuthProviders;
use Plasma\OAuth\OAuthStateStore;
use Pterodactyl\Contracts\Users\CompletesLogins;
use Pterodactyl\Models\User;

/**
 * Browser endpoints of the OAuth flow under /plasma/oauth. Failures redirect with a fixed
 * `oauth_error` code; nothing the provider sends is reflected.
 */
#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class OAuthController
{
    private const string LOGIN_PAGE = '/auth/login';

    private const string ACCOUNT_PAGE = '/account/oauth';

    public function __construct(private OAuthFlow $flow, private OAuthProviders $providers) {}

    #[Unauthenticated]
    #[Endpoint('List sign-in providers', 'Enabled providers for the login page.')]
    #[Response(['data' => [['id' => 1, 'name' => 'Discord', 'provider_key' => 'discord', 'provider_type' => 'discord', 'icon' => 'discord', 'button_colour' => '#5865F2']]])]
    public function providers(): JsonResponse
    {
        return new JsonResponse(['data' => $this->providers->publicList()]);
    }

    public function redirect(Request $request, string $provider): RedirectResponse
    {
        return $this->start($request, $provider, OAuthStateStore::MODE_LOGIN);
    }

    public function link(Request $request, string $provider): RedirectResponse
    {
        if (! $request->user() instanceof User) {
            return new RedirectResponse(self::LOGIN_PAGE);
        }

        return $this->start($request, $provider, OAuthStateStore::MODE_LINK);
    }

    public function callback(Request $request, string $provider, CompletesLogins $logins): RedirectResponse
    {
        $current = $request->user();
        $current = $current instanceof User ? $current : null;

        try {
            $user = $this->flow->finish($request->session(), $provider, $request->query(), $current);
        } catch (OAuthFailure $oAuthFailure) {
            return $this->failed($current instanceof User ? self::ACCOUNT_PAGE : self::LOGIN_PAGE, $oAuthFailure->reason);
        }

        if (! $user instanceof User) {
            return new RedirectResponse(self::ACCOUNT_PAGE.'?oauth_linked=1');
        }

        if ($current instanceof User) {
            // Already signed in: a sign-in flow never switches the session to another account.
            return new RedirectResponse(self::ACCOUNT_PAGE);
        }

        $result = $logins->complete($user);
        if (! $result->complete) {
            return $this->failed(self::LOGIN_PAGE, OAuthFailure::TWO_FACTOR);
        }

        return new RedirectResponse($this->sameSitePath($result->intended));
    }

    private function start(Request $request, string $provider, string $mode): RedirectResponse
    {
        $current = $request->user();

        try {
            $url = $this->flow->start($request->session(), $provider, $mode, $current instanceof User ? $current : null);
        } catch (OAuthFailure $oAuthFailure) {
            return $this->failed($mode === OAuthStateStore::MODE_LINK ? self::ACCOUNT_PAGE : self::LOGIN_PAGE, $oAuthFailure->reason);
        }

        return new RedirectResponse($url);
    }

    private function failed(string $page, string $code): RedirectResponse
    {
        return new RedirectResponse($page.'?oauth_error='.rawurlencode($code));
    }

    private function sameSitePath(string $intended): string
    {
        return str_starts_with($intended, '/') && ! str_starts_with($intended, '//') && ! str_contains($intended, '\\') ? $intended : '/';
    }
}
