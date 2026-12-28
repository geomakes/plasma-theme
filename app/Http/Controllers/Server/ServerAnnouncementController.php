<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Server;

use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\Http\Presenters\AnnouncementPresenter;
use Plasma\Models\Announcement;
use Pterodactyl\Models\Server;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final class ServerAnnouncementController
{
    /** Display data only: anyone who can see the server (owner, subuser, root admin) may read it. */
    #[Endpoint('List announcements for a server', "Active announcements that target this server's node and egg.")]
    #[Response(['data' => [['id' => 1, 'enabled' => true, 'variation' => 'split', 'placement' => 'above-content', 'type' => 'info', 'icon' => 'bullhorn', 'title' => 'Maintenance', 'text' => 'Node restarts at 02:00 UTC.', 'button_label' => null, 'button_link' => null, 'egg_ids' => null, 'node_ids' => null, 'is_permanent' => true, 'expires_at' => null, 'order' => 0, 'created_at' => '2026-12-18T12:00:00+00:00', 'updated_at' => '2026-12-18T12:00:00+00:00']]])]
    public function index(Server $server): JsonResponse
    {
        $announcements = Announcement::query()
            ->active()
            ->forNode($server->node_id)
            ->forEgg($server->egg_id)
            ->orderBy('order')
            ->orderByDesc('created_at')
            ->get();

        return new JsonResponse(['data' => $announcements->map(AnnouncementPresenter::present(...))->values()->all()]);
    }
}
