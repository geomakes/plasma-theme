<?php

declare(strict_types=1);

namespace Plasma\EggImages;

use Illuminate\Http\UploadedFile;
use Plasma\Images\UploadedImages;
use Plasma\PlasmaExtension;
use Pterodactyl\Models\Egg;
use Pterodactyl\Services\Extensions\ExtensionRepository;
use Pterodactyl\Services\Extensions\ExtensionSettings;

/**
 * Card images per egg: one upload per egg, kept by {@see UploadedImages} (the panel's extension
 * file store) and at most 2048 KB each.
 */
final readonly class EggImages
{
    public const int MAX_KILOBYTES = 2048;

    private const string KEY_PREFIX = 'egg_image.';

    public function __construct(
        private UploadedImages $images,
        private ExtensionRepository $extensions,
    ) {}

    /** @return array<string, string> egg uuid => public URL */
    public function urls(): array
    {
        $urls = [];
        foreach ($this->settings()->getByPrefix(self::KEY_PREFIX) as $uuid => $name) {
            if (is_string($name) && $name !== '') {
                $urls[(string) $uuid] = UploadedImages::url($name);
            }
        }

        return $urls;
    }

    /** Stores the upload as the egg's image, deleting the one it replaces; returns its URL. */
    public function replace(Egg $egg, UploadedFile $upload): string
    {
        $name = $this->images->store($upload, self::MAX_KILOBYTES);
        $settings = $this->settings();
        $previous = $settings->get(self::KEY_PREFIX.$egg->uuid);
        $settings->set(self::KEY_PREFIX.$egg->uuid, $name);
        $this->images->delete($previous);

        return UploadedImages::url($name);
    }

    public function remove(Egg $egg): void
    {
        $settings = $this->settings();
        $previous = $settings->get(self::KEY_PREFIX.$egg->uuid);
        $settings->forget(self::KEY_PREFIX.$egg->uuid);
        $this->images->delete($previous);
    }

    private function settings(): ExtensionSettings
    {
        return $this->extensions->settings(PlasmaExtension::ID);
    }
}
