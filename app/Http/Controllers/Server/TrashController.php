<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Server;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\Settings\PlasmaSettings;
use Plasma\Settings\Setting;
use Plasma\Trash\ServerTrash;
use Plasma\Trash\TrashPath;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class TrashController
{
    public function __construct(private ServerTrash $trash, private PlasmaSettings $settings) {}

    #[Endpoint('Move files to the trash', 'Needs the file.update and file.delete permissions. Items land in /plasma_trash, renamed "name (2)" on collision.')]
    #[BodyParam('directory', 'string', 'Folder holding the items, e.g. "/world".', required: false, example: '/')]
    #[BodyParam('files', 'string[]', 'Names inside that folder (1 to 100, no slashes).', example: ['server.log'])]
    #[Response(null, 204)]
    public function store(Request $request, Server $server): JsonResponse
    {
        $this->authorize($request, $server);
        $directory = $request->input('directory', '/');

        $this->trash->trash(
            $server,
            TrashPath::directory(is_string($directory) ? $directory : ''),
            TrashPath::names($request->input('files'), ServerTrash::MAX_FILES),
        );

        return new JsonResponse(null, JsonResponse::HTTP_NO_CONTENT);
    }

    #[Endpoint('Restore files from the trash', 'Items return to the folder they came from; an existing item with the same name blocks the restore (422).')]
    #[BodyParam('files', 'string[]', 'Names inside /plasma_trash.', example: ['server.log'])]
    #[Response(null, 204)]
    public function restore(Request $request, Server $server): JsonResponse
    {
        $this->authorize($request, $server);

        $this->trash->restore($server, TrashPath::names($request->input('files'), ServerTrash::MAX_FILES));

        return new JsonResponse(null, JsonResponse::HTTP_NO_CONTENT);
    }

    private function authorize(Request $request, Server $server): void
    {
        $user = $request->user();
        abort_unless(
            $user instanceof User && $user->can(Permissions::FileUpdate->value, $server) && $user->can(Permissions::FileDelete->value, $server),
            JsonResponse::HTTP_FORBIDDEN,
            'You do not have permission to use the trash.',
        );
        abort_unless($this->settings->bool(Setting::TrashEnabled), JsonResponse::HTTP_UNPROCESSABLE_ENTITY, 'The trash is turned off.');
    }
}
