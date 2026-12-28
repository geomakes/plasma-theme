<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Client;

use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\Navigation\NavigationTree;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class NavigationController
{
    public function __construct(private NavigationTree $tree) {}

    /**
     * `permission` values are display hints for hiding entries; the core endpoints behind
     * the links enforce the real permissions.
     */
    #[Endpoint('List navigation links', 'Enabled entries only, as a two-level tree.')]
    #[Response(['links' => [[
        'id' => 1, 'type' => 'link', 'scope' => 'dashboard', 'label' => 'Servers', 'url' => '/', 'icon' => 'server',
        'new_tab' => false, 'enabled' => true, 'permission' => null, 'order' => 0, 'badge_text' => null,
        'badge_background' => null, 'badge_color' => null, 'badge_icon' => null, 'children' => [],
    ]]])]
    public function index(): JsonResponse
    {
        return new JsonResponse(['links' => $this->tree->visible()]);
    }
}
