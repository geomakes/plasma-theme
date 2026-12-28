<?php

declare(strict_types=1);

use Plasma\Models\ServerFolder;
use Plasma\Tests\Support\PanelModels;

const FOLDERS = '/api/client/extensions/plasma-theme/folders';

test('folders belong to their creator; user_id in the request is ignored', function (): void {
    $owner = PanelModels::user();
    $other = PanelModels::user();

    $id = $this->actingAs($owner)->postJson(FOLDERS, ['name' => 'Mine', 'color' => '#112233', 'user_id' => $other->id])->assertCreated()->json('data.id');

    expect(ServerFolder::query()->findOrFail($id)->user_id)->toBe($owner->id);
    $this->actingAs($other)->getJson(FOLDERS.'/'.$id)->assertNotFound();
    $this->actingAs($other)->putJson(FOLDERS.'/'.$id, ['name' => 'Stolen'])->assertNotFound();
    $this->actingAs($other)->deleteJson(FOLDERS.'/'.$id)->assertNotFound();
    expect(ServerFolder::query()->findOrFail($id)->name)->toBe('Mine');
});

test('only accessible servers can be filed, and numeric server ids work for removal', function (): void {
    $user = PanelModels::user();
    $mine = PanelModels::server($user);
    $foreign = PanelModels::server();
    $folder = $this->actingAs($user)->postJson(FOLDERS, ['name' => 'F', 'color' => '#112233'])->json('data.id');

    $this->actingAs($user)->postJson(FOLDERS.'/'.$folder.'/servers', ['server_id' => $foreign->id])->assertNotFound();
    $this->actingAs($user)->postJson(FOLDERS.'/'.$folder.'/servers', ['server_id' => $mine->id])->assertOk();
    $this->actingAs($user)->getJson(FOLDERS)->assertJsonPath('server_ids_in_folders', [$mine->id]);

    $this->actingAs($user)->deleteJson(FOLDERS.'/'.$folder.'/servers/'.$mine->id)->assertNoContent();
    $this->actingAs($user)->getJson(FOLDERS)->assertJsonPath('server_ids_in_folders', []);
});

test("a folder cannot be moved into its own subfolder or into another user's folder", function (): void {
    $user = PanelModels::user();
    $parent = $this->actingAs($user)->postJson(FOLDERS, ['name' => 'P', 'color' => '#112233'])->json('data.id');
    $child = $this->actingAs($user)->postJson(FOLDERS, ['name' => 'C', 'color' => '#112233', 'parent_id' => $parent])->json('data.id');
    $foreign = $this->actingAs(PanelModels::user())->postJson(FOLDERS, ['name' => 'X', 'color' => '#112233'])->json('data.id');

    $this->actingAs($user)->putJson(FOLDERS.'/'.$parent, ['parent_id' => $child])->assertUnprocessable();
    $this->actingAs($user)->putJson(FOLDERS.'/'.$parent, ['parent_id' => $foreign])->assertNotFound();
});

test('at most 25 folders per user', function (): void {
    $user = PanelModels::user();
    foreach (range(1, 25) as $index) {
        $this->actingAs($user)->postJson(FOLDERS, ['name' => 'F'.$index, 'color' => '#112233'])->assertCreated();
    }

    $this->actingAs($user)->postJson(FOLDERS, ['name' => 'F26', 'color' => '#112233'])->assertForbidden();
});

test('a folder shows its subfolders, and administrators can file any server', function (): void {
    $admin = PanelModels::user(true);
    $server = PanelModels::server();
    $this->actingAs($admin);
    $parent = $this->postJson(FOLDERS, ['name' => 'Parent', 'slug' => 'parent', 'color' => '#112233'])->assertCreated()->json('data.id');
    $child = $this->postJson(FOLDERS, ['name' => 'Child', 'color' => '#445566', 'parent_id' => $parent])->assertCreated()->json('data.id');
    $this->postJson(FOLDERS.'/'.$child.'/servers', ['server_id' => $server->id])->assertSuccessful();

    $shown = $this->getJson(FOLDERS.'/'.$parent)->assertOk()->assertJsonPath('data.name', 'Parent');
    expect(json_encode($shown->json('data')))->toContain('Child');
    $this->getJson(FOLDERS)->assertOk()->assertJsonPath('server_ids_in_folders', [$server->id]);
});

test('a folder cannot move into its own subfolder or into a folder of another user', function (): void {
    $this->actingAs(PanelModels::user());
    $foreign = $this->postJson(FOLDERS, ['name' => 'Foreign', 'color' => '#000000'])->assertCreated()->json('data.id');
    $this->actingAs(PanelModels::user());
    $parent = $this->postJson(FOLDERS, ['name' => 'Parent', 'color' => '#112233'])->assertCreated()->json('data.id');
    $child = $this->postJson(FOLDERS, ['name' => 'Child', 'color' => '#112233', 'parent_id' => $parent])->assertCreated()->json('data.id');

    $this->putJson(FOLDERS.'/'.$parent, ['parent_id' => $child])->assertUnprocessable();
    $this->putJson(FOLDERS.'/'.$parent, ['parent_id' => $parent])->assertUnprocessable();
    $this->putJson(FOLDERS.'/'.$parent, ['parent_id' => $foreign])->assertNotFound();
    $this->putJson(FOLDERS.'/'.$child, ['parent_id' => null, 'slug' => 'top-level'])->assertOk()->assertJsonPath('data.slug', 'top-level');
    expect(ServerFolder::query()->findOrFail($parent)->parent_id)->toBeNull();
});
