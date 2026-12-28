<?php

declare(strict_types=1);

namespace Plasma\Theme;

use Plasma\PlasmaExtension;
use Pterodactyl\Services\Extensions\ExtensionAssetPublisher;
use Pterodactyl\Services\Extensions\ExtensionManifest;
use Pterodactyl\Services\Themes\ThemeRepository;
use Pterodactyl\Services\Themes\ThemeSetting;

/**
 * Head tags pointing the browser at the uploaded favicon, else at the uploaded logo, else at the
 * Plasma logo of the published build. The panel caches the result; FreshHeadTags drops it on a change.
 */
final readonly class FaviconHeadTags
{
    /** The favicon, else a logo: whoever uploads only a logo expects it on the tab too. */
    private const array SETTINGS = ['favicon', 'logo_dark', 'logo_light'];

    /** These three are written to dist by vite.config.mjs. */
    private const string DEFAULT_ICON = 'plasma-logo.svg';

    private const string DEFAULT_ICON_PNG = 'plasma-logo-32.png';

    private const string HOME_SCREEN_ICON = 'plasma-logo-180.png';

    public function __construct(private ThemeRepository $themes, private ExtensionAssetPublisher $assets) {}

    /** @return list<array<string, string>> */
    public function tags(): array
    {
        $manifest = $this->themes->installed()->get(PlasmaExtension::ID);
        if (! $manifest instanceof ExtensionManifest) {
            return [];
        }

        $url = $this->uploaded($manifest);
        if ($url === null) {
            // The PNGs are for browsers that do not draw an SVG tab icon and for home screens.
            $png = $this->assets->assetUrl($manifest, self::DEFAULT_ICON_PNG);

            return [
                ['tag' => 'link', 'rel' => 'icon', 'href' => $png, 'type' => 'image/png', 'sizes' => '32x32'],
                ['tag' => 'link', 'rel' => 'icon', 'href' => $this->assets->assetUrl($manifest, self::DEFAULT_ICON), 'type' => 'image/svg+xml'],
                ['tag' => 'link', 'rel' => 'shortcut icon', 'href' => $png],
                ['tag' => 'link', 'rel' => 'apple-touch-icon', 'href' => $this->assets->assetUrl($manifest, self::HOME_SCREEN_ICON), 'sizes' => '180x180'],
            ];
        }

        return [
            ['tag' => 'link', 'rel' => 'icon', 'href' => $url],
            ['tag' => 'link', 'rel' => 'shortcut icon', 'href' => $url],
            ['tag' => 'link', 'rel' => 'apple-touch-icon', 'href' => $url],
        ];
    }

    private function uploaded(ExtensionManifest $manifest): ?string
    {
        $settings = $this->themes->settings($manifest);
        foreach (self::SETTINGS as $setting) {
            $url = $settings->get(ThemeSetting::KEY_PREFIX.$setting);
            if (is_string($url) && $url !== '') {
                return $url;
            }
        }

        return null;
    }
}
