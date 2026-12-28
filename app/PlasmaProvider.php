<?php

declare(strict_types=1);

namespace Plasma;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Http\Events\RequestHandled;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use LogicException;
use Plasma\Captcha\LoginCaptchaGate;
use Plasma\Console\PurgeTrashCommand;
use Plasma\Egress\DnsHostResolver;
use Plasma\Egress\EgressPolicy;
use Plasma\Egress\HostResolver;
use Plasma\Egress\PublicHttpsPolicy;
use Plasma\Settings\SettingDefinitions;
use Plasma\Theme\FaviconHeadTags;
use Plasma\Theme\FreshHeadTags;
use Plasma\Theme\SeoHeadTags;
use Pterodactyl\Extensions\ExtensionProvider;
use Pterodactyl\Http\Middleware\VerifyReCaptcha;
use Pterodactyl\Services\Extensions\ExtensionSettingsDefinition;

final class PlasmaProvider extends ExtensionProvider
{
    public const string REGISTER_LIMITER = PlasmaExtension::KEY_PREFIX.'-register';

    private const int REGISTRATIONS_PER_MINUTE = 5;

    public function register(): void
    {
        $this->app->bind(EgressPolicy::class, PublicHttpsPolicy::class);
        $this->app->bind(HostResolver::class, DnsHostResolver::class);
    }

    public function boot(): void
    {
        throw_unless($this->id() === PlasmaExtension::ID, LogicException::class, sprintf('Plasma expects the extension id "%s", the manifest declares "%s".', PlasmaExtension::ID, $this->id()));

        $this->registerApiRoutes();
        $this->registerRootRoutes($this->extensionPath('routes', 'root.php'), PlasmaExtension::ROOT_PREFIX);
        $this->registerSettings(new ExtensionSettingsDefinition($this->settings(), SettingDefinitions::all()));
        $this->loadExtensionTranslations();
        $this->registerHeadTags(fn (): array => [
            ...$this->app->make(FaviconHeadTags::class)->tags(),
            ...$this->app->make(SeoHeadTags::class)->tags(),
        ]);
        Event::listen(RequestHandled::class, FreshHeadTags::class);
        $this->registerCommands([PurgeTrashCommand::class]);
        $this->registerSchedule(function (Schedule $schedule): void {
            $schedule->command(PlasmaExtension::ID.':purge-trash')->hourly()->withoutOverlapping();
        });

        RateLimiter::for(self::REGISTER_LIMITER, fn (Request $request): Limit => Limit::perMinute(self::REGISTRATIONS_PER_MINUTE)->by(self::REGISTER_LIMITER.'|'.($request->ip() ?? 'unknown')));

        // The panel resolves the `recaptcha` middleware of POST /auth/login from the container
        // for each request; the subclass puts Plasma's captcha before the password check
        // and is a no-op while the extension is unavailable.
        $this->app->bind(VerifyReCaptcha::class, LoginCaptchaGate::class);
    }
}
