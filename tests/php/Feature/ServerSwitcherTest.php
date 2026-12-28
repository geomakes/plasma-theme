<?php

declare(strict_types=1);

use Plasma\Tests\Support\FakeServerStates;
use Plasma\Tests\Support\PanelModels;
use Pterodactyl\Contracts\Servers\ReadsServerState;

const SWITCHER = '/api/client/extensions/plasma-theme/servers';

function fakeStates(array $states): FakeServerStates
{
    $fake = new FakeServerStates($states);
    app()->instance(ReadsServerState::class, $fake);

    return $fake;
}

test('the switcher lists own and shared servers by name with the state the panel shows', function (): void {
    $user = PanelModels::user();
    $zeta = PanelModels::server($user, ['name' => 'Zeta']);
    $alpha = PanelModels::server($user, ['name' => 'Alpha']);
    $shared = PanelModels::server(null, ['name' => 'Middle']);
    $shared->subusers()->create(['user_id' => $user->id, 'permissions' => ['websocket.connect']]);
    PanelModels::server(null, ['name' => 'Somebody else']);
    fakeStates([$zeta->uuid => 'running', $alpha->uuid => 'stopped']);

    $this->actingAs($user)->getJson(SWITCHER)->assertOk()->assertExactJson(['data' => [
        ['identifier' => $alpha->uuidShort, 'uuid' => $alpha->uuid, 'name' => 'Alpha', 'status' => 'offline'],
        ['identifier' => $shared->uuidShort, 'uuid' => $shared->uuid, 'name' => 'Middle', 'status' => null],
        ['identifier' => $zeta->uuidShort, 'uuid' => $zeta->uuid, 'name' => 'Zeta', 'status' => 'running'],
    ]]);
});

test('the list is cached per user, so another visit does not ask Wings again', function (): void {
    $user = PanelModels::user();
    $server = PanelModels::server($user);
    $states = fakeStates([$server->uuid => 'running']);

    $this->actingAs($user)->getJson(SWITCHER)->assertOk();
    $this->actingAs($user)->getJson(SWITCHER)->assertOk()->assertJsonCount(1, 'data');
    $this->actingAs(PanelModels::user())->getJson(SWITCHER)->assertOk()->assertExactJson(['data' => []]);
    expect($states->reads)->toBe([$server->uuid]);

    $this->travel(16)->seconds();
    $this->actingAs($user)->getJson(SWITCHER)->assertOk();
    expect($states->reads)->toHaveCount(2);
});

test('guests cannot list servers', function (): void {
    $this->getJson(SWITCHER)->assertUnauthorized();
});
