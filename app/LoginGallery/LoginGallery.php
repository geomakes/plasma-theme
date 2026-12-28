<?php

declare(strict_types=1);

namespace Plasma\LoginGallery;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Plasma\Images\UploadedImages;
use Plasma\PlasmaExtension;
use Pterodactyl\Services\Extensions\ExtensionRepository;
use Pterodactyl\Services\Extensions\ExtensionSettings;

/**
 * The art of the sign-in panel: the pictures an administrator uploaded in the
 * Theme Editor, kept by {@see UploadedImages} and listed oldest upload first.
 *
 * One setting per picture (`login_gallery.<id>` => stored file name), as the panel's own file
 * settings are stored: uninstalling the extension then removes both the files and their rows. The
 * id carries the upload instant, so the stored keys sort into the order the pictures were added.
 * The caption a picture is shown with lives beside it (`login_gallery_caption.<id>`), so the
 * picture's own row stays the plain file reference the panel cleans up on uninstall.
 */
final readonly class LoginGallery
{
    public const int MAX_KILOBYTES = 2048;

    /** Enough for the three marquee columns several times over, and a bound on what one panel stores. */
    public const int MAX_IMAGES = 24;

    /** A caption is a title over the card, not a paragraph: what the design's cards can show. */
    public const int MAX_CAPTION = 48;

    /** Milliseconds of the upload, then random digits that keep two uploads in the same millisecond apart. */
    public const string ID_PATTERN = '[0-9]{13}-[a-f0-9]{6}';

    private const string KEY_PREFIX = 'login_gallery.';

    private const string CAPTION_PREFIX = 'login_gallery_caption.';

    public function __construct(
        private UploadedImages $images,
        private ExtensionRepository $extensions,
    ) {}

    /** @return list<array{id: string, image: string, caption: string}> oldest upload first */
    public function all(): array
    {
        $captions = $this->captions();
        $entries = [];
        foreach ($this->names() as $id => $name) {
            $entries[] = ['id' => $id, 'image' => UploadedImages::url($name), 'caption' => $captions[$id] ?? ''];
        }

        return $entries;
    }

    public function count(): int
    {
        return count($this->names());
    }

    /**
     * Stores one more picture at the end of the gallery.
     *
     * @return array{id: string, image: string, caption: string}
     */
    public function add(UploadedFile $upload, string $caption = ''): array
    {
        $names = $this->names();
        if (count($names) >= self::MAX_IMAGES) {
            throw ValidationException::withMessages(['file' => sprintf('The sign-in gallery holds %d images. Remove one before adding another.', self::MAX_IMAGES)]);
        }

        $name = $this->images->store($upload, self::MAX_KILOBYTES);
        $id = $this->nextId(array_keys($names));
        $this->settings()->set(self::KEY_PREFIX.$id, $name);
        $stored = $this->writeCaption($id, $caption);

        return ['id' => $id, 'image' => UploadedImages::url($name), 'caption' => $stored];
    }

    /**
     * Names a stored picture, or takes its name away with an empty caption.
     *
     * @return array{id: string, image: string, caption: string}|null null when the id names nothing
     */
    public function rename(string $id, string $caption): ?array
    {
        $name = $this->names()[$id] ?? null;
        if ($name === null) {
            return null;
        }

        return ['id' => $id, 'image' => UploadedImages::url($name), 'caption' => $this->writeCaption($id, $caption)];
    }

    /** Whether the id named a picture; its file is deleted with it. */
    public function remove(string $id): bool
    {
        $name = $this->names()[$id] ?? null;
        if ($name === null) {
            return false;
        }

        $this->settings()->forget(self::KEY_PREFIX.$id);
        $this->settings()->forget(self::CAPTION_PREFIX.$id);
        $this->images->delete($name);

        return true;
    }

    /**
     * The stored file name of every picture, keyed by id, oldest first. Keys that do not match
     * the id format, and values that are not a stored name, are left out: only this class writes
     * them, so anything else is a leftover of an older version or of a hand-edited database.
     *
     * @return array<string, string>
     */
    private function names(): array
    {
        $names = [];
        foreach ($this->settings()->getByPrefix(self::KEY_PREFIX) as $id => $name) {
            $id = (string) $id;
            if (is_string($name) && $name !== '' && preg_match('/\A'.self::ID_PATTERN.'\z/', $id) === 1) {
                $names[$id] = $name;
            }
        }

        ksort($names);

        return $names;
    }

    /**
     * The caption of every picture that has one, keyed by id.
     *
     * @return array<string, string>
     */
    private function captions(): array
    {
        $captions = [];
        foreach ($this->settings()->getByPrefix(self::CAPTION_PREFIX) as $id => $caption) {
            if (is_string($caption) && $caption !== '') {
                $captions[(string) $id] = $caption;
            }
        }

        return $captions;
    }

    /** Stores the caption a picture is shown with; returns what was stored, which may be nothing. */
    private function writeCaption(string $id, string $caption): string
    {
        $clean = $this->clean($caption);
        if ($clean === '') {
            $this->settings()->forget(self::CAPTION_PREFIX.$id);
        } else {
            $this->settings()->set(self::CAPTION_PREFIX.$id, $clean);
        }

        return $clean;
    }

    /**
     * A caption as it is stored: one line of at most MAX_CAPTION characters. Line breaks and other
     * control characters become spaces, so a caption can never break the card it is drawn on.
     */
    private function clean(string $caption): string
    {
        $text = preg_replace('/\p{C}+/u', ' ', $caption) ?? '';

        return mb_substr(mb_trim(preg_replace('/\s+/u', ' ', $text) ?? $text), 0, self::MAX_CAPTION);
    }

    /**
     * An id that sorts after every stored one, so a picture is always added at the end even when
     * the clock of the panel moved backwards between two uploads.
     *
     * @param  list<string>  $taken  ids already in use, oldest first
     */
    private function nextId(array $taken): string
    {
        $last = $taken === [] ? 0 : (int) mb_substr((string) end($taken), 0, 13);
        $milliseconds = max((int) round(microtime(true) * 1000), $last + 1);

        return sprintf('%013d-%s', $milliseconds, bin2hex(random_bytes(3)));
    }

    private function settings(): ExtensionSettings
    {
        return $this->extensions->settings(PlasmaExtension::ID);
    }
}
