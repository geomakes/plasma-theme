<?php

declare(strict_types=1);

use Plasma\Models\Announcement;
use Plasma\Models\Link;
use Plasma\Tests\Support\PanelModels;

const ADMIN_LINKS = '/api/admin/extensions/plasma-theme/links';

const ADMIN_ANNOUNCEMENTS = '/api/admin/extensions/plasma-theme/announcements';

test('link URLs must be same-site paths or http(s)', function (string $url): void {
    $this->actingAs(PanelModels::user(true))
        ->postJson(ADMIN_LINKS, ['type' => 'link', 'scope' => 'dashboard', 'label' => 'Bad', 'url' => $url])
        ->assertUnprocessable();
    expect(Link::query()->where('label', 'Bad')->exists())->toBeFalse();
})->with(['javascript:alert(1)', 'data:text/html,x', '//evil.example', 'vbscript:x', ' javascript:alert(1)']);

test('safe link URLs, including server placeholders, are stored', function (): void {
    $this->actingAs(PanelModels::user(true))
        ->postJson(ADMIN_LINKS, ['type' => 'link', 'scope' => 'server', 'label' => 'Docs', 'url' => '/server/$id/files'])
        ->assertCreated()->assertJsonPath('link.url', '/server/$id/files');
});

test('an edit cannot turn a link into a javascript: URL', function (): void {
    $link = Link::query()->where('label', 'Servers')->firstOrFail();

    $this->actingAs(PanelModels::user(true))->putJson(ADMIN_LINKS.'/'.$link->id, ['url' => 'javascript:alert(1)'])->assertUnprocessable();
    expect($link->refresh()->url)->toBe('/');
});

test('badges use page keys and a child always joins its dropdown as a link', function (): void {
    $admin = PanelModels::user(true);
    $overview = Link::query()->where('label', 'Overview')->firstOrFail();

    $this->actingAs($admin)->postJson(ADMIN_LINKS, ['type' => 'badge', 'scope' => 'server', 'label' => 'New', 'url' => 'server:files', 'badge_text' => 'NEW'])
        ->assertCreated()->assertJsonPath('link.badge_background', '#6bdacc');
    $this->actingAs($admin)->postJson(ADMIN_LINKS, ['type' => 'badge', 'scope' => 'server', 'label' => 'New', 'url' => '/server/$id'])->assertUnprocessable();
    $this->actingAs($admin)->postJson(ADMIN_LINKS, ['type' => 'dropdown', 'scope' => 'account', 'label' => 'Child', 'url' => '/x', 'parent_id' => $overview->id])
        ->assertCreated()->assertJsonPath('link.type', 'link')->assertJsonPath('link.scope', 'server');
});

test('signed-in users only receive enabled links', function (): void {
    $management = Link::query()->where('label', 'Management')->firstOrFail();
    $management->update(['enabled' => false]);
    Link::query()->where('label', 'Console')->update(['enabled' => false]);

    $links = $this->actingAs(PanelModels::user())->getJson('/api/client/extensions/plasma-theme/links')->assertOk()->json('links');
    $labels = collect($links)->flatMap(fn (array $link): array => [$link['label'], ...array_column($link['children'], 'label')])->all();

    expect($labels)->not->toContain('Management')->not->toContain('Files')->not->toContain('Console')->toContain('Dashboard');
});

test('the default navigation has Dashboard first under Overview', function (): void {
    $overview = Link::query()->where('scope', 'server')->where('label', 'Overview')->firstOrFail();

    expect($overview->children()->pluck('url')->all())->toBe(['/server/$id/dashboard', '/server/$id']);
});

test('resetting a scope restores the defaults and keeps badges', function (): void {
    $admin = PanelModels::user(true);
    Link::query()->where('scope', 'account')->whereNull('parent_id')->delete();
    $this->actingAs($admin)->postJson(ADMIN_LINKS, ['type' => 'badge', 'scope' => 'account', 'label' => 'B', 'url' => 'account:api', 'badge_text' => 'Hi'])->assertCreated();

    $this->actingAs($admin)->postJson(ADMIN_LINKS.'/reset', ['scope' => 'account'])->assertOk();

    expect(Link::query()->where('scope', 'account')->whereNull('parent_id')->where('type', 'link')->count())->toBe(4)
        ->and(Link::query()->where('type', 'badge')->where('url', 'account:api')->exists())->toBeTrue();
});

test('announcement buttons only link to safe URLs and the text is stored as plain text', function (): void {
    $admin = PanelModels::user(true);
    $payload = ['variation' => 'split', 'placement' => 'topbar', 'type' => 'info', 'icon' => 'bullhorn'];

    $this->actingAs($admin)->postJson(ADMIN_ANNOUNCEMENTS, [...$payload, 'button_link' => 'javascript:alert(1)'])->assertUnprocessable();
    $this->actingAs($admin)->postJson(ADMIN_ANNOUNCEMENTS, [...$payload, 'text' => str_repeat('a', 5001)])->assertUnprocessable();

    $created = $this->actingAs($admin)->postJson(ADMIN_ANNOUNCEMENTS, [...$payload, 'text' => "<b>bold</b>\x07 text", 'button_link' => 'https://status.example.com'])->assertCreated();
    expect($created->json('data.text'))->toBe('<b>bold</b> text')
        ->and($created->headers->get('Content-Type'))->toContain('application/json');
});

test('server announcements honour node, egg, enabled and expiry', function (): void {
    $owner = PanelModels::user();
    $server = PanelModels::server($owner);
    $base = ['variation' => 'split', 'placement' => 'topbar', 'type' => 'info', 'icon' => 'bullhorn'];
    Announcement::query()->create([...$base, 'title' => 'everywhere']);
    Announcement::query()->create([...$base, 'title' => 'this node', 'node_ids' => [$server->node_id]]);
    Announcement::query()->create([...$base, 'title' => 'other egg', 'egg_ids' => [$server->egg_id + 1000]]);
    Announcement::query()->create([...$base, 'title' => 'disabled', 'enabled' => false]);
    Announcement::query()->create([...$base, 'title' => 'expired', 'is_permanent' => false, 'expires_at' => now()->subDay()]);

    $titles = $this->actingAs($owner)->getJson('/api/client/servers/'.$server->uuid.'/extensions/plasma-theme/announcements')->assertOk()->json('data.*.title');

    expect($titles)->toEqualCanonicalizing(['everywhere', 'this node']);
});

test('admin endpoints refuse non-administrators', function (string $method, string $uri): void {
    $this->actingAs(PanelModels::user())->json($method, $uri, [])->assertForbidden();
})->with([
    ['GET', ADMIN_LINKS],
    ['POST', ADMIN_LINKS.'/reset'],
    ['GET', ADMIN_ANNOUNCEMENTS],
    ['GET', ADMIN_ANNOUNCEMENTS.'/targets'],
    ['POST', '/api/admin/extensions/plasma-theme/oauth'],
]);

test('an announcement can be listed, changed and deleted', function (): void {
    $admin = PanelModels::user(true);
    $nodes = [PanelModels::server()->node_id, PanelModels::server()->node_id];
    $base = ['variation' => 'split', 'placement' => 'topbar', 'type' => 'info', 'icon' => 'bullhorn'];
    $second = Announcement::query()->create([...$base, 'title' => 'Second', 'order' => 2]);
    $first = Announcement::query()->create([...$base, 'title' => 'First', 'order' => 1]);

    $this->actingAs($admin)->getJson(ADMIN_ANNOUNCEMENTS)->assertOk()->assertJsonPath('data.*.title', ['First', 'Second']);

    $uri = ADMIN_ANNOUNCEMENTS.'/'.$first->id;
    $this->actingAs($admin)->putJson($uri, ['title' => 'Renamed', 'node_ids' => [(string) $nodes[0], $nodes[1]], 'is_permanent' => false, 'expires_at' => '2030-01-01T00:00:00Z', 'order' => 9])
        ->assertOk()->assertJsonPath('data.title', 'Renamed')->assertJsonPath('data.node_ids', $nodes)->assertJsonPath('data.order', 9)->assertJsonPath('data.type', 'info');
    expect($first->refresh()->expires_at)->not->toBeNull();

    // No targets means everywhere, and a permanent announcement forgets its expiry.
    $this->actingAs($admin)->putJson($uri, ['node_ids' => [], 'is_permanent' => true])
        ->assertOk()->assertJsonPath('data.node_ids', null)->assertJsonPath('data.expires_at', null);

    $this->actingAs($admin)->deleteJson($uri)->assertOk()->assertExactJson(['ok' => true]);
    expect(Announcement::query()->pluck('id')->all())->toBe([$second->id]);
});

test('announcement targets are the nodes and eggs of the panel', function (): void {
    $server = PanelModels::server();

    $targets = $this->actingAs(PanelModels::user(true))->getJson(ADMIN_ANNOUNCEMENTS.'/targets')->assertOk();

    expect(collect($targets->json('nodes'))->firstWhere('id', $server->node_id))->toHaveKeys(['id', 'name', 'fqdn'])
        ->and(collect($targets->json('eggs'))->firstWhere('id', $server->egg_id))->toMatchArray(['name' => 'Test egg', 'tags' => []]);
});

test('links are listed with their children, reordered among siblings only, and deleted with their dropdown', function (): void {
    $admin = PanelModels::user(true);
    $this->actingAs($admin);
    $parent = $this->postJson(ADMIN_LINKS, ['type' => 'dropdown', 'scope' => 'account', 'label' => 'Tools', 'url' => '/ignored'])->assertCreated()->assertJsonPath('link.url', '')->json('link.id');
    $child = fn (string $label): int => $this->postJson(ADMIN_LINKS, ['type' => 'dropdown', 'scope' => 'server', 'label' => $label, 'url' => '/x', 'parent_id' => $parent])
        ->assertCreated()->assertJsonPath('link.scope', 'account')->assertJsonPath('link.type', 'link')->json('link.id');
    [$one, $two] = [$child('One'), $child('Two')];
    $outside = $this->postJson(ADMIN_LINKS, ['type' => 'link', 'scope' => 'account', 'label' => 'Outside', 'url' => '/o'])->assertCreated()->json('link');

    $this->postJson(ADMIN_LINKS.'/reorder', ['ids' => [$two, $one, $outside['id']], 'parent_id' => $parent])->assertOk();

    $tools = collect($this->getJson(ADMIN_LINKS)->assertOk()->json('links'))->firstWhere('id', $parent);
    expect(array_column($tools['children'], 'label'))->toBe(['Two', 'One'])
        ->and(Link::query()->findOrFail($outside['id'])->order)->toBe($outside['order']);

    $this->postJson(ADMIN_LINKS.'/reorder', ['ids' => [$outside['id'], $parent]])->assertOk();
    expect(Link::query()->findOrFail($outside['id'])->order)->toBe(0)->and(Link::query()->findOrFail($parent)->order)->toBe(1);

    $this->deleteJson(ADMIN_LINKS.'/'.$parent)->assertOk()->assertExactJson(['success' => true]);
    expect(Link::query()->whereKey([$parent, $one, $two])->exists())->toBeFalse();
});

test('a link cannot be added to a plain link, and a repeated order list is refused', function (): void {
    $this->actingAs(PanelModels::user(true));
    $plain = Link::query()->where('type', 'link')->whereNull('parent_id')->firstOrFail();

    $this->postJson(ADMIN_LINKS, ['type' => 'link', 'scope' => 'account', 'label' => 'Child', 'url' => '/x', 'parent_id' => $plain->id])->assertUnprocessable();
    $this->postJson(ADMIN_LINKS.'/reorder', ['ids' => [$plain->id, $plain->id]])->assertUnprocessable();
    expect(Link::query()->where('label', 'Child')->exists())->toBeFalse();
});

test('a badge belongs to one page: it needs a scope, gets the default colours and is updated in place', function (): void {
    $this->actingAs(PanelModels::user(true));
    $badge = ['type' => 'badge', 'label' => 'B', 'url' => 'account:api', 'badge_text' => 'New'];

    $this->postJson(ADMIN_LINKS, $badge)->assertUnprocessable();
    $this->postJson(ADMIN_LINKS, [...$badge, 'scope' => 'account', 'url' => '/account'])->assertUnprocessable();

    $created = $this->postJson(ADMIN_LINKS, [...$badge, 'scope' => 'account'])->assertCreated()->json('link');
    expect($created['badge_background'])->toMatch('/^#[0-9a-f]{6}$/i')->and($created['badge_color'])->toMatch('/^#[0-9a-f]{6}$/i');

    $this->postJson(ADMIN_LINKS, [...$badge, 'scope' => 'account', 'badge_text' => 'Hot', 'badge_background' => '#ABC'])
        ->assertOk()->assertJsonPath('link.id', $created['id'])->assertJsonPath('link.badge_text', 'Hot')->assertJsonPath('link.badge_background', '#aabbcc');
});
