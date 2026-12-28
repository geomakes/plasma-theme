<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Client;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\Folders\UserFolders;
use Plasma\Http\Presenters\FolderPresenter;
use Plasma\Models\ServerFolder;
use Pterodactyl\Models\User;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class FolderController
{
    private const string COLOUR = '/^#[0-9A-Fa-f]{6}$/';

    private const string SLUG = '/^[a-z0-9-]+$/';

    private const array EXAMPLE = [
        'id' => 1, 'parent_id' => null, 'name' => 'Minecraft', 'slug' => 'minecraft', 'color' => '#6bdacc', 'sort_order' => 0,
        'children' => [], 'servers' => [['id' => 4, 'uuid' => '0b6c1d2e-3f40-4a5b-9c6d-7e8f90a1b2c3', 'name' => 'Survival', 'sort_order' => 0]],
        'server_count' => 1,
    ];

    public function __construct(private UserFolders $folders) {}

    #[Endpoint('List my server folders', 'Own folders as a tree, plus the ids of every filed server.')]
    #[Response(['data' => [self::EXAMPLE], 'server_ids_in_folders' => [4]])]
    public function index(Request $request): JsonResponse
    {
        $user = $this->user($request);

        return new JsonResponse([
            'data' => FolderPresenter::tree($this->folders->all($user)),
            'server_ids_in_folders' => $this->folders->filedServerIds($user),
        ]);
    }

    #[Endpoint('Show one of my folders')]
    #[Response(['data' => self::EXAMPLE])]
    public function show(Request $request, int $folder): JsonResponse
    {
        $all = $this->folders->all($this->user($request));
        $model = $all->firstWhere('id', $folder);
        abort_unless($model instanceof ServerFolder, JsonResponse::HTTP_NOT_FOUND);

        return new JsonResponse(['data' => FolderPresenter::present($model, FolderPresenter::tree($all, $model->id))]);
    }

    #[Endpoint('Create a folder', 'At most 25 folders per user.')]
    #[Response(['data' => self::EXAMPLE], 201)]
    public function store(Request $request): JsonResponse
    {
        $user = $this->user($request);
        /** @var array{name: string, slug?: string|null, color: string, parent_id?: int|null} $data */
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'slug' => ['sometimes', 'nullable', 'string', 'max:100', 'regex:'.self::SLUG, Rule::unique(ServerFolder::class, 'slug')->where('user_id', $user->id)],
            'color' => ['required', 'string', 'regex:'.self::COLOUR],
            'parent_id' => ['sometimes', 'nullable', 'integer'],
        ]);

        $folder = $this->folders->create($user, $data);

        return new JsonResponse(['data' => FolderPresenter::present($folder)], JsonResponse::HTTP_CREATED);
    }

    #[Endpoint('Update a folder', 'Partial update; a folder cannot move into itself or its own subfolders.')]
    #[Response(['data' => self::EXAMPLE])]
    public function update(Request $request, int $folder): JsonResponse
    {
        $user = $this->user($request);
        $model = $this->folders->owned($user, $folder);
        /** @var array{name?: string, slug?: string|null, color?: string, parent_id?: int|null, sort_order?: int} $data */
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'slug' => ['sometimes', 'nullable', 'string', 'max:100', 'regex:'.self::SLUG, Rule::unique(ServerFolder::class, 'slug')->where('user_id', $user->id)->ignore($model->id)],
            'color' => ['sometimes', 'required', 'string', 'regex:'.self::COLOUR],
            'parent_id' => ['sometimes', 'nullable', 'integer'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ]);

        return new JsonResponse(['data' => FolderPresenter::present($this->folders->update($user, $model, $data))]);
    }

    #[Endpoint('Delete a folder', 'Subfolders are deleted with it; servers are only unfiled.')]
    #[Response(null, 204)]
    public function destroy(Request $request, int $folder): JsonResponse
    {
        $this->folders->owned($this->user($request), $folder)->delete();

        return new JsonResponse(null, JsonResponse::HTTP_NO_CONTENT);
    }

    #[Endpoint('File a server in a folder', "The server must be accessible to the user; it leaves the user's other folders.")]
    #[BodyParam('server_id', 'integer', 'Internal id of the server.', example: 4)]
    #[Response(['success' => true])]
    public function addServer(Request $request, int $folder): JsonResponse
    {
        $user = $this->user($request);
        $model = $this->folders->owned($user, $folder);
        $request->validate(['server_id' => ['required', 'integer', 'min:1']]);

        $this->folders->file($user, $model, $request->integer('server_id'));

        return new JsonResponse(['success' => true]);
    }

    #[Endpoint('Take a server out of a folder')]
    #[Response(null, 204)]
    public function removeServer(Request $request, int $folder, int $serverId): JsonResponse
    {
        $this->folders->unfile($this->folders->owned($this->user($request), $folder), $serverId);

        return new JsonResponse(null, JsonResponse::HTTP_NO_CONTENT);
    }

    private function user(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User, JsonResponse::HTTP_UNAUTHORIZED);

        return $user;
    }
}
