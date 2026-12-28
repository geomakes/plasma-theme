<?php

declare(strict_types=1);

namespace Plasma\Settings;

use Illuminate\Validation\Rule;
use Plasma\Validation\BillingEndpointUrl;
use Plasma\Validation\NavigableUrl;
use Pterodactyl\Services\Extensions\ExtensionSettingDefinition;

/**
 * The provider settings of Plasma (shown in Admin › Extensions and the Plasma editor).
 *
 * Exposure: secrets are password fields (encrypted, masked, never sent to a browser);
 * only what the sign-in and registration pages need is public (guests); everything
 * else is delivered to signed-in users only.
 */
final class SettingDefinitions
{
    private const string TAB_BRANDING = 'Branding';

    private const string TAB_NAVIGATION = 'Navigation';

    private const string TAB_BILLING = 'Billing';

    private const string TAB_RAM_ALERT = 'RAM alert';

    private const string TAB_SERVER = 'Server pages';

    private const string TAB_AUTH = 'Sign-in & registration';

    private const string TAB_SIDE_CONSOLE = 'Side console';

    /** @return list<ExtensionSettingDefinition> */
    public static function all(): array
    {
        return [
            ...self::branding(),
            ...self::navigation(),
            ...self::billing(),
            ...self::ramAlert(),
            ...self::serverPages(),
            ...self::authentication(),
            ...self::sideConsole(),
        ];
    }

    /** @return list<ExtensionSettingDefinition> */
    private static function branding(): array
    {
        return [
            self::text(Setting::SiteName, 'Plasma', ['nullable', 'string', 'max:100'])
                ->label('Site name')
                ->help('Shown in the browser tab and the layout. Empty keeps the panel name.')
                ->tab(self::TAB_BRANDING)
                ->frontend()
                ->public()
                ->frontendType('string'),
            self::text(Setting::CopyrightText, 'Plasma © '.date('Y'), ['nullable', 'string', 'max:200'])
                ->label('Footer text')
                ->help('Text shown in the page footer.')
                ->tab(self::TAB_BRANDING)
                ->frontend()
                ->public()
                ->frontendType('string'),
        ];
    }

    /** @return list<ExtensionSettingDefinition> */
    private static function navigation(): array
    {
        return [
            self::text(Setting::DiscordInviteLink, '', ['nullable', 'string', 'max:255', 'regex:~^(?:|https://\S+)$~'])
                ->label('Discord invite URL')
                ->help('An https:// invite link to your community server.')
                ->tab(self::TAB_NAVIGATION)
                ->frontend()
                ->frontendType('string'),
            self::toggle(Setting::ShowDiscordNavbar, false)
                ->label('Discord button in the top bar')
                ->tab(self::TAB_NAVIGATION)
                ->frontend()
                ->frontendType('boolean'),
            self::toggle(Setting::ShowEmailNavbar, true)
                ->label('Support button in the top bar')
                ->tab(self::TAB_NAVIGATION)
                ->frontend()
                ->frontendType('boolean'),
            self::text(Setting::SupportLink, '', ['nullable', 'string', 'max:255', 'regex:~^(?:|https://\S+|mailto:\S+)$~'])
                ->label('Support URL')
                ->help('An https:// page or a mailto: address used by the support button.')
                ->tab(self::TAB_NAVIGATION)
                ->frontend()
                ->frontendType('string'),
            self::toggle(Setting::ShowTopbar, true)
                ->label('Show the top bar')
                ->tab(self::TAB_NAVIGATION)
                ->frontend()
                ->frontendType('boolean'),
        ];
    }

    /** @return list<ExtensionSettingDefinition> */
    private static function billing(): array
    {
        return [
            self::toggle(Setting::BillingEnabled, false)
                ->label('Billing card')
                ->help('Shows server owners the plan and status of their service.')
                ->tab(self::TAB_BILLING)
                ->frontend()
                ->frontendType('boolean'),
            ExtensionSettingDefinition::make(Setting::BillingPlatform->value, Setting::BillingPlatform->value, 'whmcs', ['string', Rule::in(['whmcs', 'paymenter'])])
                ->label('Billing platform')
                ->tab(self::TAB_BILLING)
                ->field('select', [
                    ['value' => 'whmcs', 'label' => 'WHMCS'],
                    ['value' => 'paymenter', 'label' => 'Paymenter'],
                ])
                ->frontend()
                ->frontendType('string'),
            self::text(Setting::BillingUrl, '', ['nullable', 'string', 'max:255', new BillingEndpointUrl])
                ->label('Billing URL')
                ->help('Base https:// URL of the billing installation. Private, loopback and link-local addresses are refused.')
                ->tab(self::TAB_BILLING)
                ->frontend()
                ->frontendType('string'),
            self::secret(Setting::BillingApiKey)
                ->label('Paymenter API key')
                ->tab(self::TAB_BILLING),
            self::secret(Setting::BillingApiIdentifier)
                ->label('WHMCS API identifier')
                ->tab(self::TAB_BILLING),
            self::secret(Setting::BillingApiSecret)
                ->label('WHMCS API secret')
                ->help('Grant it only the read actions GetClientsProducts and GetClientsDetails.')
                ->tab(self::TAB_BILLING),
        ];
    }

    /** @return list<ExtensionSettingDefinition> */
    private static function ramAlert(): array
    {
        return [
            self::toggle(Setting::RamUpgradeEnabled, false)
                ->label('RAM alert')
                ->help('Suggests an upgrade when memory use passes the threshold.')
                ->tab(self::TAB_RAM_ALERT)
                ->frontend()
                ->frontendType('boolean'),
            self::number(Setting::RamUpgradeThreshold, 85, 50, 100)
                ->label('Threshold (%)')
                ->tab(self::TAB_RAM_ALERT)
                ->frontend()
                ->frontendType('number'),
            self::text(Setting::RamUpgradeTitle, 'Memory almost full', ['nullable', 'string', 'max:100'])
                ->label('Alert title')
                ->tab(self::TAB_RAM_ALERT)
                ->frontend()
                ->frontendType('string'),
            ExtensionSettingDefinition::make(Setting::RamUpgradeText->value, Setting::RamUpgradeText->value, 'This server is close to its memory limit. A larger plan keeps it running smoothly.', ['string', 'max:500'])
                ->label('Alert text')
                ->tab(self::TAB_RAM_ALERT)
                ->textarea(500)
                ->frontend()
                ->frontendType('string'),
            self::text(Setting::RamUpgradeLink, '/store', ['nullable', 'string', 'max:255', new NavigableUrl])
                ->label('Upgrade link')
                ->help('A path on this site (/store) or an http(s) URL.')
                ->tab(self::TAB_RAM_ALERT)
                ->frontend()
                ->frontendType('string'),
        ];
    }

    /** @return list<ExtensionSettingDefinition> */
    private static function serverPages(): array
    {
        return [
            self::toggle(Setting::PlayerCountEnabled, false)
                ->label('Player count')
                ->tab(self::TAB_SERVER)
                ->frontend()
                ->frontendType('boolean'),
            ExtensionSettingDefinition::make(Setting::PlayerCountPlacement->value, Setting::PlayerCountPlacement->value, 'sidebar', ['string', Rule::in(['sidebar', 'stat_block', 'server_card'])])
                ->label('Player count placement')
                ->tab(self::TAB_SERVER)
                ->field('select', [
                    ['value' => 'sidebar', 'label' => 'Sidebar'],
                    ['value' => 'stat_block', 'label' => 'Statistics block'],
                    ['value' => 'server_card', 'label' => 'Server card'],
                ])
                ->frontend()
                ->frontendType('string'),
            self::toggle(Setting::TrashEnabled, true)
                ->label('File trash')
                ->help('Deleted files are moved to a trash folder on the server first.')
                ->tab(self::TAB_SERVER)
                ->frontend()
                ->frontendType('boolean'),
            self::number(Setting::TrashAutoDeleteHours, 168, 1, 8760)
                ->label('Trash retention (hours)')
                ->help('Trashed files older than this are deleted permanently.')
                ->tab(self::TAB_SERVER)
                ->frontend()
                ->frontendType('number'),
        ];
    }

    /** @return list<ExtensionSettingDefinition> */
    private static function authentication(): array
    {
        return [
            self::toggle(Setting::RegistrationEnabled, false)
                ->label('Public registration')
                ->tab(self::TAB_AUTH)
                ->frontend()
                ->public()
                ->frontendType('boolean'),
            ExtensionSettingDefinition::make(Setting::CaptchaProvider->value, Setting::CaptchaProvider->value, 'none', ['string', Rule::in(['none', 'cloudflare_turnstile', 'google_recaptcha', 'hcaptcha'])])
                ->label('Captcha provider')
                ->help('Captcha is enforced only when the site key and the secret key are both set.')
                ->tab(self::TAB_AUTH)
                ->field('select', [
                    ['value' => 'none', 'label' => 'None'],
                    ['value' => 'cloudflare_turnstile', 'label' => 'Cloudflare Turnstile'],
                    ['value' => 'google_recaptcha', 'label' => 'Google reCAPTCHA v2'],
                    ['value' => 'hcaptcha', 'label' => 'hCaptcha'],
                ])
                ->frontend()
                ->public()
                ->frontendType('string'),
            self::text(Setting::CaptchaSiteKey, '', ['nullable', 'string', 'max:255'])
                ->label('Captcha site key')
                ->tab(self::TAB_AUTH)
                ->frontend()
                ->public()
                ->frontendType('string'),
            self::secret(Setting::CaptchaSecretKey)
                ->label('Captcha secret key')
                ->tab(self::TAB_AUTH),
        ];
    }

    /** @return list<ExtensionSettingDefinition> */
    private static function sideConsole(): array
    {
        return [
            self::toggle(Setting::SideConsoleEnabled, true)
                ->label('Side console')
                ->help('A slide-out console drawer on server pages.')
                ->tab(self::TAB_SIDE_CONSOLE)
                ->frontend()
                ->frontendType('boolean'),
            ExtensionSettingDefinition::make(Setting::SideConsoleLabel->value, Setting::SideConsoleLabel->value, 'Console', ['string', 'max:32'])
                ->label('Tab label')
                ->tab(self::TAB_SIDE_CONSOLE)
                ->frontend()
                ->frontendType('string'),
            ExtensionSettingDefinition::make(Setting::SideConsolePosition->value, Setting::SideConsolePosition->value, 'right', ['string', Rule::in(['left', 'right'])])
                ->label('Screen edge')
                ->tab(self::TAB_SIDE_CONSOLE)
                ->field('select', [
                    ['value' => 'right', 'label' => 'Right'],
                    ['value' => 'left', 'label' => 'Left'],
                ])
                ->frontend()
                ->frontendType('string'),
            self::number(Setting::SideConsoleWidth, 380, 280, 720)
                ->label('Width (px)')
                ->tab(self::TAB_SIDE_CONSOLE)
                ->frontend()
                ->frontendType('number'),
            self::toggle(Setting::SideConsoleDefaultOpen, false)
                ->label('Open by default')
                ->tab(self::TAB_SIDE_CONSOLE)
                ->frontend()
                ->frontendType('boolean'),
            self::toggle(Setting::SideConsoleHideOnConsole, true)
                ->label('Hide on the console page')
                ->tab(self::TAB_SIDE_CONSOLE)
                ->frontend()
                ->frontendType('boolean'),
        ];
    }

    /** @param ValidationRuleSet $rules */
    private static function text(Setting $setting, string $default, array $rules): ExtensionSettingDefinition
    {
        return ExtensionSettingDefinition::make($setting->value, $setting->value, $default, $rules)
            ->normalizeUsing(static fn (mixed $value): string => is_string($value) ? $value : '');
    }

    private static function toggle(Setting $setting, bool $default): ExtensionSettingDefinition
    {
        return ExtensionSettingDefinition::make($setting->value, $setting->value, $default, ['boolean'])
            ->field('toggle')
            ->normalizeUsing(static fn (mixed $value): bool => filter_var($value, FILTER_VALIDATE_BOOLEAN));
    }

    private static function number(Setting $setting, int $default, int $min, int $max): ExtensionSettingDefinition
    {
        return ExtensionSettingDefinition::make($setting->value, $setting->value, $default, ['integer', 'min:'.$min, 'max:'.$max])
            ->field('number')
            ->normalizeUsing(static fn (mixed $value): int => is_numeric($value) ? max($min, min($max, (int) $value)) : $default);
    }

    private static function secret(Setting $setting): ExtensionSettingDefinition
    {
        return ExtensionSettingDefinition::make($setting->value, $setting->value, '', ['nullable', 'string', 'max:255'])
            ->normalizeUsing(static fn (mixed $value): string => is_string($value) ? $value : '')
            ->field('password');
    }
}
