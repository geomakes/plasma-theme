<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Admin;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\Http\Requests\Admin\LinkRequest;
use Plasma\Models\Link;
use Plasma\Navigation\DefaultNavigation;
use Plasma\Navigation\LinkWriter;
use Plasma\Navigation\NavigationTree;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class LinkController
{
    private const array EXAMPLE = [
        'id' => 7, 'type' => 'dropdown', 'scope' => 'server', 'label' => 'Overview', 'url' => '', 'icon' => 'terminal',
        'new_tab' => false, 'enabled' => true, 'permission' => null, 'order' => 0, 'badge_text' => null,
        'badge_background' => null, 'badge_color' => null, 'badge_icon' => null,
        'children' => [[
            'id' => 8, 'type' => 'link', 'scope' => 'server', 'label' => 'Console', 'url' => '/server/$id', 'icon' => 'terminal',
            'new_tab' => false, 'enabled' => true, 'permission' => '', 'order' => 0, 'badge_text' => null,
            'badge_background' => null, 'badge_color' => null, 'badge_icon' => null, 'children' => [],
        ]],
    ];

    public function __construct(private NavigationTree $tree, private LinkWriter $writer) {}

    #[Endpoint('List navigation links (admin)', 'Every entry, including disabled ones.')]
    #[Response(['links' => [self::EXAMPLE]])]
    public function index(): JsonResponse
    {
        return new JsonResponse(['links' => $this->tree->all()]);
    }

    #[Endpoint('Create a navigation link', 'With `parent_id` the entry becomes a link inside that dropdown. A badge for a page that already has one updates it.')]
    #[Response(['link' => self::EXAMPLE], 201)]
    public function store(LinkRequest $request): JsonResponse
    {
        $link = $this->writer->create($request->toAttributes(), $request->parentId());
        $status = $link->wasRecentlyCreated ? JsonResponse::HTTP_CREATED : JsonResponse::HTTP_OK;

        return new JsonResponse(['link' => $this->tree->present($link->load('children'))], $status);
    }

    #[Endpoint('Update a navigation link', 'Partial update; an entry cannot be moved to another parent.')]
    #[Response(['link' => self::EXAMPLE])]
    public function update(LinkRequest $request, Link $link): JsonResponse
    {
        $link->update($request->toAttributes());

        return new JsonResponse(['link' => $this->tree->present($link->refresh()->load('children'))]);
    }

    #[Endpoint('Reorder navigation links', 'Sets `order` to the position in `ids` for siblings under `parent_id` (null: top level).')]
    #[BodyParam('ids', 'integer[]', 'Entry ids in their new order.', example: [3, 1, 2])]
    #[BodyParam('parent_id', 'integer', 'Parent dropdown id, or null for top-level entries.', required: false, nullable: true)]
    #[Response(['success' => true])]
    public function reorder(Request $request): JsonResponse
    {
        $request->validate([
            'ids' => ['required', 'array', 'max:500'],
            'ids.*' => ['integer', 'distinct'],
            'parent_id' => ['sometimes', 'nullable', 'integer'],
        ]);

        $ids = array_values(array_map(fn (mixed $id): int => is_numeric($id) ? (int) $id : 0, $request->array('ids')));
        $this->writer->reorder($ids, $request->filled('parent_id') ? $request->integer('parent_id') : null);

        return new JsonResponse(['success' => true]);
    }

    #[Endpoint('Reset a navigation scope', 'Replaces the top-level links of the scope (badges are kept) with the defaults.')]
    #[BodyParam('scope', 'string', 'dashboard, account or server.', example: 'server')]
    #[Response(['links' => [self::EXAMPLE]])]
    public function reset(Request $request): JsonResponse
    {
        $request->validate(['scope' => ['required', 'string', Rule::in(DefaultNavigation::SCOPES)]]);

        DefaultNavigation::reset($request->string('scope')->toString());

        return new JsonResponse(['links' => $this->tree->all()]);
    }

    #[Endpoint('Delete a navigation link', 'Deleting a dropdown deletes its links.')]
    #[Response(['success' => true])]
    public function destroy(Link $link): JsonResponse
    {
        $link->delete();

        return new JsonResponse(['success' => true]);
    }
}
