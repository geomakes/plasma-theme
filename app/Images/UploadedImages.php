<?php

declare(strict_types=1);

namespace Plasma\Images;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Plasma\PlasmaExtension;
use Pterodactyl\Services\Extensions\ExtensionSettingFiles;

/**
 * Pictures an administrator uploads, kept in the panel's extension file store (type decided from
 * the content, random names, private disk, served with nosniff and a sandbox CSP). Accepted types
 * are the panel's IMAGES set (PNG, JPEG, GIF, WebP, AVIF; never SVG) at most 10000 px per side.
 * The panel does not measure AVIF dimensions, so Plasma does before handing the bytes over.
 */
final readonly class UploadedImages
{
    public const int MAX_DIMENSION = 10000;

    public function __construct(private ExtensionSettingFiles $files) {}

    /** The public URL a stored name is served from. */
    public static function url(string $name): string
    {
        return ExtensionSettingFiles::url(PlasmaExtension::ID, $name);
    }

    /** Validates and stores one upload; returns the stored name, which is the setting's value. */
    public function store(UploadedFile $upload, int $maxKilobytes): string
    {
        $this->assertAvifDimensions($upload);

        return $this->files->store(PlasmaExtension::ID, $upload, ExtensionSettingFiles::IMAGES, $maxKilobytes);
    }

    /** Deletes a stored file. Anything that is not a stored name, and a missing file, are ignored. */
    public function delete(mixed $name): void
    {
        if (is_string($name) && $name !== '') {
            // A missing old file must not fail the upload or removal that replaced it.
            rescue(fn () => $this->files->delete(PlasmaExtension::ID, $name));
        }
    }

    private function assertAvifDimensions(UploadedFile $upload): void
    {
        $bytes = $upload->isValid() ? $upload->getContent() : '';
        $isAvif = mb_substr($bytes, 4, 4, '8bit') === 'ftyp' && str_contains(mb_substr($bytes, 8, 24, '8bit'), 'avif');
        if (! $isAvif) {
            return;
        }

        $size = @getimagesizefromstring($bytes);
        if ($size === false || $size['mime'] !== 'image/avif') {
            throw ValidationException::withMessages(['file' => 'The image is corrupt or unreadable.']);
        }

        if ($size[0] < 1 || $size[1] < 1 || $size[0] > self::MAX_DIMENSION || $size[1] > self::MAX_DIMENSION) {
            throw ValidationException::withMessages(['file' => sprintf('The image has unreasonable dimensions (max %d px per side).', self::MAX_DIMENSION)]);
        }
    }
}
