<?php

declare(strict_types=1);

namespace Plasma\Theme;

use Plasma\PlasmaExtension;
use Pterodactyl\Services\Extensions\ExtensionManifest;
use Pterodactyl\Services\Themes\ThemeRepository;
use Pterodactyl\Services\Themes\ThemeSetting;

/**
 * The SEO head tags of the Theme Editor's "SEO & Meta" tab: the meta description and the Open
 * Graph / Twitter title and description. `seo_indexing` off adds a `googlebot` noindex meta — the
 * panel owns `name="robots"` and rejects it from extensions, so the crawler-specific meta is the
 * closest the head-tag API allows.
 */
final readonly class SeoHeadTags
{
    private const string PREFIX = ThemeSetting::KEY_PREFIX;

    public function __construct(private ThemeRepository $themes) {}

    /** @return list<array<string, string>> */
    public function tags(): array
    {
        $manifest = $this->themes->installed()->get(PlasmaExtension::ID);
        if (! $manifest instanceof ExtensionManifest) {
            return [];
        }

        $settings = $this->themes->settings($manifest);
        $read = static function (string $key) use ($settings): string {
            $value = $settings->get(self::PREFIX.$key);

            return is_string($value) ? mb_trim($value) : '';
        };

        $title = $read('seo_meta_title');
        $description = $read('seo_meta_description');
        $indexing = $settings->get(self::PREFIX.'seo_indexing');

        $tags = [];
        if ($description !== '') {
            $tags[] = ['tag' => 'meta', 'name' => 'description', 'content' => $description];
        }
        if ($title !== '') {
            $tags[] = ['tag' => 'meta', 'property' => 'og:title', 'content' => $title];
            $tags[] = ['tag' => 'meta', 'name' => 'twitter:title', 'content' => $title];
        }
        if ($description !== '') {
            $tags[] = ['tag' => 'meta', 'property' => 'og:description', 'content' => $description];
            $tags[] = ['tag' => 'meta', 'name' => 'twitter:description', 'content' => $description];
        }
        if ($indexing === false || $indexing === 0 || $indexing === '0' || $indexing === 'false') {
            $tags[] = ['tag' => 'meta', 'name' => 'googlebot', 'content' => 'noindex, nofollow'];
        }

        return $tags;
    }
}
