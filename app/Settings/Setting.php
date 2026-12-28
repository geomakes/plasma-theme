<?php

declare(strict_types=1);

namespace Plasma\Settings;

/** Keys of the provider settings declared in SettingDefinitions. */
enum Setting: string
{
    case SiteName = 'site_name';
    case CopyrightText = 'copyright_text';
    case DiscordInviteLink = 'discord_invite_link';
    case ShowDiscordNavbar = 'show_discord_navbar';
    case ShowEmailNavbar = 'show_email_navbar';
    case SupportLink = 'support_link';
    case ShowTopbar = 'show_topbar';
    case BillingEnabled = 'billing_enabled';
    case BillingPlatform = 'billing_platform';
    case BillingUrl = 'billing_url';
    case BillingApiKey = 'billing_api_key';
    case BillingApiIdentifier = 'billing_api_identifier';
    case BillingApiSecret = 'billing_api_secret';
    case RamUpgradeEnabled = 'ram_upgrade_enabled';
    case RamUpgradeThreshold = 'ram_upgrade_threshold';
    case RamUpgradeTitle = 'ram_upgrade_title';
    case RamUpgradeText = 'ram_upgrade_text';
    case RamUpgradeLink = 'ram_upgrade_link';
    case PlayerCountEnabled = 'player_count_enabled';
    case PlayerCountPlacement = 'player_count_placement';
    case TrashEnabled = 'trash_enabled';
    case TrashAutoDeleteHours = 'trash_auto_delete_hours';
    case RegistrationEnabled = 'registration_enabled';
    case CaptchaProvider = 'captcha_provider';
    case CaptchaSiteKey = 'captcha_site_key';
    case CaptchaSecretKey = 'captcha_secret_key';
    case SideConsoleEnabled = 'side_console_enabled';
    case SideConsoleLabel = 'side_console_label';
    case SideConsolePosition = 'side_console_position';
    case SideConsoleWidth = 'side_console_width';
    case SideConsoleDefaultOpen = 'side_console_default_open';
    case SideConsoleHideOnConsole = 'side_console_hide_on_console';
}
