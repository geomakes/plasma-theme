<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Client;

use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\EggImages\EggImages;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class EggImageMapController
{
    public function __construct(private EggImages $images) {}

    #[Endpoint('Map egg UUIDs to card images')]
    #[Response(['data' => ['5e1f6a2b-7c3d-4e8f-9a0b-1c2d3e4f5a6b' => '/extension-files/plasma-theme/0123456789abcdef0123456789abcdef01234567.png']])]
    public function index(): JsonResponse
    {
        return new JsonResponse(['data' => (object) $this->images->urls()]);
    }
}
