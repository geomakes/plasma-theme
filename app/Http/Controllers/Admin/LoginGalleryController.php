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
use Knuckles\Scribe\Attributes\UrlParam;
use Plasma\LoginGallery\LoginGallery;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class LoginGalleryController
{
    private const string EXAMPLE_ID = '1766793600000-a1b2c3';

    private const string EXAMPLE_IMAGE = '/extension-files/plasma-theme/0123456789abcdef0123456789abcdef01234567.png';

    /** The caption rules of every endpoint here; the gallery trims and shortens what arrives. */
    private const array CAPTION_RULES = ['nullable', 'string', 'max:48'];

    public function __construct(private LoginGallery $gallery) {}

    #[Endpoint('List the sign-in gallery', 'The pictures of the sign-in panel, oldest upload first.')]
    #[Response(['data' => [['id' => self::EXAMPLE_ID, 'image' => self::EXAMPLE_IMAGE, 'caption' => 'Minecraft']], 'max' => LoginGallery::MAX_IMAGES])]
    public function index(): JsonResponse
    {
        return new JsonResponse(['data' => $this->gallery->all(), 'max' => LoginGallery::MAX_IMAGES]);
    }

    #[Endpoint('Add a picture to the sign-in gallery', 'PNG, JPEG, GIF, WebP or AVIF (no SVG), at most 2048 KB and 10000 px per side. At most 24 pictures are kept.')]
    #[BodyParam('file', 'file', 'The image file (multipart/form-data).')]
    #[BodyParam('caption', 'string', 'The name drawn over the card, at most 48 characters. Optional.', required: false)]
    #[Response(['data' => ['id' => self::EXAMPLE_ID, 'image' => self::EXAMPLE_IMAGE, 'caption' => 'Minecraft']], 201)]
    public function store(Request $request): JsonResponse
    {
        // 2048 KB: keep in sync with LoginGallery::MAX_KILOBYTES; the validator rule needs a literal bound.
        $request->validate(['file' => ['required', 'file', 'max:2048'], 'caption' => self::CAPTION_RULES]);
        $file = $request->file('file');
        abort_unless($file instanceof UploadedFile, JsonResponse::HTTP_UNPROCESSABLE_ENTITY);

        return new JsonResponse(['data' => $this->gallery->add($file, $request->string('caption')->toString())], JsonResponse::HTTP_CREATED);
    }

    #[Endpoint('Name a picture of the sign-in gallery', 'The caption drawn over the card. An empty caption takes the name away.')]
    #[UrlParam('image', 'string', 'The id the list returned.', example: self::EXAMPLE_ID)]
    #[BodyParam('caption', 'string', 'At most 48 characters.', required: false)]
    #[Response(['data' => ['id' => self::EXAMPLE_ID, 'image' => self::EXAMPLE_IMAGE, 'caption' => 'Minecraft']])]
    public function update(Request $request, string $image): JsonResponse
    {
        $request->validate(['caption' => self::CAPTION_RULES]);
        $entry = $this->gallery->rename($image, $request->string('caption')->toString());
        abort_if($entry === null, JsonResponse::HTTP_NOT_FOUND);

        return new JsonResponse(['data' => $entry]);
    }

    #[Endpoint('Remove a picture from the sign-in gallery')]
    #[UrlParam('image', 'string', 'The id the list returned.', example: self::EXAMPLE_ID)]
    #[Response(['ok' => true])]
    public function destroy(string $image): JsonResponse
    {
        abort_unless($this->gallery->remove($image), JsonResponse::HTTP_NOT_FOUND);

        return new JsonResponse(['ok' => true]);
    }
}
