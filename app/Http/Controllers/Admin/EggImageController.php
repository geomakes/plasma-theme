<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Admin;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\EggImages\EggImages;
use Pterodactyl\Models\Egg;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class EggImageController
{
    public function __construct(private EggImages $images) {}

    #[Endpoint('List eggs with their card image')]
    #[Response(['data' => [['id' => 1, 'uuid' => '5e1f6a2b-7c3d-4e8f-9a0b-1c2d3e4f5a6b', 'name' => 'Paper', 'tags' => ['minecraft'], 'image' => '/extension-files/plasma-theme/0123456789abcdef0123456789abcdef01234567.png']]])]
    public function index(): JsonResponse
    {
        $urls = $this->images->urls();

        return new JsonResponse([
            'data' => Egg::query()->with('tags')->orderBy('name')->get()->map(fn (Egg $egg): array => [
                'id' => $egg->id,
                'uuid' => $egg->uuid,
                'name' => $egg->name,
                'tags' => $egg->tags->pluck('name')->values()->all(),
                'image' => $urls[$egg->uuid] ?? null,
            ])->values()->all(),
        ]);
    }

    #[Endpoint('Upload an egg card image', 'PNG, JPEG, GIF, WebP or AVIF (no SVG), at most 2048 KB and 10000 px per side. Replaces the previous image.')]
    #[BodyParam('file', 'file', 'The image file (multipart/form-data).')]
    #[Response(['image' => '/extension-files/plasma-theme/0123456789abcdef0123456789abcdef01234567.png'])]
    public function store(Request $request, Egg $egg): JsonResponse
    {
        // 2048 KB: keep in sync with EggImages::MAX_KILOBYTES; the validator rule needs a literal bound.
        $request->validate(['file' => ['required', 'file', 'max:2048']]);
        $file = $request->file('file');
        abort_unless($file instanceof UploadedFile, JsonResponse::HTTP_UNPROCESSABLE_ENTITY);

        return new JsonResponse(['image' => $this->images->replace($egg, $file)]);
    }

    #[Endpoint('Remove an egg card image')]
    #[Response(['image' => null])]
    public function destroy(Egg $egg): JsonResponse
    {
        $this->images->remove($egg);

        return new JsonResponse(['image' => null]);
    }
}
