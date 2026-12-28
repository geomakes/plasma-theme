<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Admin;

use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\Http\Presenters\AnnouncementPresenter;
use Plasma\Http\Requests\Admin\AnnouncementRequest;
use Plasma\Models\Announcement;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Node;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final class AnnouncementController
{
    private const array EXAMPLE = [
        'id' => 1, 'enabled' => true, 'variation' => 'split', 'placement' => 'above-content', 'type' => 'info',
        'icon' => 'bullhorn', 'title' => 'Maintenance', 'text' => 'Node restarts at 02:00 UTC.', 'button_label' => null,
        'button_link' => null, 'egg_ids' => null, 'node_ids' => [1], 'is_permanent' => false,
        'expires_at' => '2026-12-31T00:00:00+00:00', 'order' => 0,
        'created_at' => '2026-12-18T12:00:00+00:00', 'updated_at' => '2026-12-18T12:00:00+00:00',
    ];

    #[Endpoint('List announcements', 'Every announcement, ordered by `order` then newest first.')]
    #[Response(['data' => [self::EXAMPLE]])]
    public function index(): JsonResponse
    {
        $announcements = Announcement::query()->orderBy('order')->latest()->get();

        return new JsonResponse(['data' => $announcements->map(AnnouncementPresenter::present(...))->values()->all()]);
    }

    #[Endpoint('List announcement targets', 'Nodes and eggs an announcement can be limited to.')]
    #[Response(['nodes' => [['id' => 1, 'name' => 'Node 1', 'fqdn' => 'node1.example.com']], 'eggs' => [['id' => 1, 'name' => 'Paper', 'tags' => ['minecraft']]]])]
    public function targets(): JsonResponse
    {
        return new JsonResponse([
            'nodes' => Node::query()->orderBy('name')->get(['id', 'name', 'fqdn'])
                ->map(fn (Node $node): array => ['id' => $node->id, 'name' => $node->name, 'fqdn' => $node->fqdn])
                ->values()->all(),
            'eggs' => Egg::query()->with('tags')->orderBy('name')->get()
                ->map(fn (Egg $egg): array => ['id' => $egg->id, 'name' => $egg->name, 'tags' => $egg->tags->pluck('name')->values()->all()])
                ->values()->all(),
        ]);
    }

    #[Endpoint('Create an announcement')]
    #[Response(['data' => self::EXAMPLE], 201)]
    public function store(AnnouncementRequest $request): JsonResponse
    {
        $announcement = Announcement::query()->create($request->toAttributes());

        return new JsonResponse(['data' => AnnouncementPresenter::present($announcement->refresh())], JsonResponse::HTTP_CREATED);
    }

    #[Endpoint('Update an announcement', 'Partial update: omitted fields keep their value.')]
    #[Response(['data' => self::EXAMPLE])]
    public function update(AnnouncementRequest $request, Announcement $announcement): JsonResponse
    {
        $announcement->update($request->toAttributes());

        return new JsonResponse(['data' => AnnouncementPresenter::present($announcement->refresh())]);
    }

    #[Endpoint('Delete an announcement')]
    #[Response(['ok' => true])]
    public function destroy(Announcement $announcement): JsonResponse
    {
        $announcement->delete();

        return new JsonResponse(['ok' => true]);
    }
}
