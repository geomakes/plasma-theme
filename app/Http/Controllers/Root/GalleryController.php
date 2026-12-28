<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Root;

use Illuminate\Http\JsonResponse;
use Plasma\EggImages\EggImages;
use Plasma\LoginGallery\LoginGallery;
use Pterodactyl\Models\Egg;

/**
 * Public art for the sign-in panel. The pictures an administrator uploaded in
 * the Theme Editor's Login gallery come first, each with the caption it was given (none when it has
 * no name); with none uploaded the egg cover images stand in, captioned with the egg names. Guests
 * only see this list; no setting, secret or user data is included.
 */
final readonly class GalleryController
{
    public function __construct(private LoginGallery $gallery, private EggImages $images) {}

    public function index(): JsonResponse
    {
        $uploaded = $this->gallery->all();
        if ($uploaded !== []) {
            return new JsonResponse(['data' => array_map(
                fn (array $entry): array => [
                    'id' => $entry['id'],
                    'name' => $entry['caption'] === '' ? null : $entry['caption'],
                    'image' => $entry['image'],
                ],
                $uploaded,
            )]);
        }

        return new JsonResponse(['data' => $this->eggCovers()]);
    }

    /** @return list<array{id: string, name: string, image: string}> */
    private function eggCovers(): array
    {
        $urls = $this->images->urls();
        if ($urls === []) {
            return [];
        }

        $entries = [];
        $eggs = Egg::query()->whereIn('uuid', array_keys($urls))->orderBy('name')->get(['uuid', 'name']);
        foreach ($eggs as $egg) {
            $image = $urls[$egg->uuid] ?? null;
            if (is_string($image) && $image !== '') {
                $entries[] = ['id' => $egg->uuid, 'name' => $egg->name, 'image' => $image];
            }
        }

        return $entries;
    }
}
