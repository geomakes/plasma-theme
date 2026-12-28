<?php

declare(strict_types=1);

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Plasma\LoginGallery\LoginGallery;
use Plasma\Tests\Support\PanelModels;
use Plasma\Tests\TestCase;
use Pterodactyl\Models\User;

function galleryUrl(string $image = ''): string
{
    return '/api/admin/extensions/plasma-theme/login-gallery'.($image === '' ? '' : '/'.$image);
}

function galleryPng(int $side = 8): UploadedFile
{
    $image = imagecreatetruecolor($side, $side);
    ob_start();
    imagepng($image);

    return UploadedFile::fake()->createWithContent('cover.png', (string) ob_get_clean());
}

/** @return array{id: string, image: string} */
function addGalleryImage(TestCase $test, User $admin, int $side = 8): array
{
    /** @var array{id: string, image: string, caption: string} $entry */
    $entry = $test->actingAs($admin)->post(galleryUrl(), ['file' => galleryPng($side)], ['Accept' => 'application/json'])->assertCreated()->json('data');

    return $entry;
}

beforeEach(function (): void {
    Storage::fake('plasma-testing');
});

test('an administrator can add, list and remove gallery images, oldest upload first', function (): void {
    $admin = PanelModels::user(true);

    $first = addGalleryImage($this, $admin, 8);
    $second = addGalleryImage($this, $admin, 9);

    expect($first['id'])->toMatch('/\A[0-9]{13}-[a-f0-9]{6}\z/')
        ->and($first['image'])->toMatch('#\A/extension-files/plasma-theme/[a-f0-9]{40}\.png\z#')
        ->and(strcmp($second['id'], $first['id']))->toBeGreaterThan(0)
        ->and($second['image'])->not->toBe($first['image']);

    $listed = $this->actingAs($admin)->getJson(galleryUrl())->assertOk();
    expect($listed->json('data'))->toBe([$first, $second])
        ->and($listed->json('max'))->toBe(LoginGallery::MAX_IMAGES)
        ->and(Storage::disk('plasma-testing')->allFiles())->toHaveCount(2);

    $this->actingAs($admin)->deleteJson(galleryUrl($first['id']))->assertOk()->assertExactJson(['ok' => true]);

    expect($this->actingAs($admin)->getJson(galleryUrl())->assertOk()->json('data'))->toBe([$second])
        ->and(Storage::disk('plasma-testing')->allFiles())->toHaveCount(1);
});

test('removing an image that is not in the gallery answers 404 and keeps the stored files', function (): void {
    $admin = PanelModels::user(true);
    $entry = addGalleryImage($this, $admin);

    $this->actingAs($admin)->deleteJson(galleryUrl('1700000000000-abcdef'))->assertNotFound();
    $this->actingAs($admin)->deleteJson(galleryUrl('not-an-id'))->assertNotFound();

    expect($this->actingAs($admin)->getJson(galleryUrl())->assertOk()->json('data'))->toBe([$entry])
        ->and(Storage::disk('plasma-testing')->allFiles())->toHaveCount(1);
});

test('SVG, oversized files, broken images and AVIF over 10000 px per side are rejected', function (UploadedFile $file): void {
    $this->actingAs(PanelModels::user(true))->post(galleryUrl(), ['file' => $file], ['Accept' => 'application/json'])->assertUnprocessable();

    expect(Storage::disk('plasma-testing')->allFiles())->toBe([]);
})->with([
    'svg' => fn (): UploadedFile => UploadedFile::fake()->createWithContent('x.svg', '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>'),
    'over 2048 KB' => fn (): UploadedFile => UploadedFile::fake()->createWithContent('big.png', "\x89PNG\r\n\x1a\n".str_repeat("\0", 2049 * 1024)),
    'avif 10001 px wide' => fn (): UploadedFile => UploadedFile::fake()->createWithContent('wide.avif', (string) file_get_contents(__DIR__.'/../Fixtures/too-wide.avif')),
    'html named .png' => fn (): UploadedFile => UploadedFile::fake()->createWithContent('x.png', '<html><script>alert(1)</script></html>'),
]);

test('AVIF is accepted, as the panel IMAGES set allows', function (): void {
    $this->actingAs(PanelModels::user(true))
        ->post(galleryUrl(), ['file' => UploadedFile::fake()->createWithContent('small.avif', (string) file_get_contents(__DIR__.'/../Fixtures/small.avif'))], ['Accept' => 'application/json'])
        ->assertCreated();

    expect(Storage::disk('plasma-testing')->allFiles())->toHaveCount(1);
});

test('the gallery stops at its maximum and says so', function (): void {
    $admin = PanelModels::user(true);
    for ($index = 0; $index < LoginGallery::MAX_IMAGES; $index++) {
        addGalleryImage($this, $admin, 8 + $index);
    }

    $this->actingAs($admin)->post(galleryUrl(), ['file' => galleryPng()], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertSee('Remove one before adding another', false);

    expect(Storage::disk('plasma-testing')->allFiles())->toHaveCount(LoginGallery::MAX_IMAGES);
});

test('only root administrators reach the gallery endpoints', function (): void {
    $admin = PanelModels::user(true);
    $entry = addGalleryImage($this, $admin);
    $user = PanelModels::user();

    $this->actingAs($user)->getJson(galleryUrl())->assertForbidden();
    $this->actingAs($user)->post(galleryUrl(), ['file' => galleryPng()], ['Accept' => 'application/json'])->assertForbidden();
    $this->actingAs($user)->deleteJson(galleryUrl($entry['id']))->assertForbidden();

    expect(Storage::disk('plasma-testing')->allFiles())->toHaveCount(1);
});

test('guests cannot read the gallery through the admin API', function (): void {
    $this->getJson(galleryUrl())->assertUnauthorized();
});

test('a picture can be named when it is uploaded, renamed later and left without a name', function (): void {
    $admin = PanelModels::user(true);

    $created = $this->actingAs($admin)
        ->post(galleryUrl(), ['file' => galleryPng(), 'caption' => '  Minecraft  '], ['Accept' => 'application/json'])
        ->assertCreated()->json('data');
    expect($created['caption'])->toBe('Minecraft');

    $renamed = $this->actingAs($admin)->patchJson(galleryUrl($created['id']), ['caption' => 'Palworld'])->assertOk()->json('data');
    expect($renamed)->toBe(['id' => $created['id'], 'image' => $created['image'], 'caption' => 'Palworld'])
        ->and($this->actingAs($admin)->getJson(galleryUrl())->json('data.0.caption'))->toBe('Palworld')
        ->and($this->getJson('/plasma/gallery')->json('data.0.name'))->toBe('Palworld');

    $this->actingAs($admin)->patchJson(galleryUrl($created['id']), ['caption' => ''])->assertOk()->assertJsonPath('data.caption', '');
    expect($this->getJson('/plasma/gallery')->json('data.0.name'))->toBeNull();
});

test('a name is stored as one short line, and a long one is refused', function (): void {
    $admin = PanelModels::user(true);
    $entry = addGalleryImage($this, $admin);

    $renamed = $this->actingAs($admin)
        ->patchJson(galleryUrl($entry['id']), ['caption' => "  Ark:\nSurvival\tAscended  "])
        ->assertOk()->json('data.caption');
    expect($renamed)->toBe('Ark: Survival Ascended');

    $this->actingAs($admin)->patchJson(galleryUrl($entry['id']), ['caption' => str_repeat('a', 49)])->assertUnprocessable();
    expect($this->actingAs($admin)->getJson(galleryUrl())->json('data.0.caption'))->toBe('Ark: Survival Ascended');
});

test('naming a picture that is not in the gallery answers 404, and non-admins cannot name any', function (): void {
    $admin = PanelModels::user(true);
    $entry = addGalleryImage($this, $admin);

    $this->actingAs($admin)->patchJson(galleryUrl('1700000000000-abcdef'), ['caption' => 'Nothing'])->assertNotFound();
    $this->actingAs($admin)->patchJson(galleryUrl('not-an-id'), ['caption' => 'Nothing'])->assertNotFound();
    $this->actingAs(PanelModels::user())->patchJson(galleryUrl($entry['id']), ['caption' => 'Nothing'])->assertForbidden();

    expect($this->actingAs($admin)->getJson(galleryUrl())->json('data.0.caption'))->toBe('');
});

test('removing a named picture takes its name with it', function (): void {
    $admin = PanelModels::user(true);
    $entry = addGalleryImage($this, $admin);
    $this->actingAs($admin)->patchJson(galleryUrl($entry['id']), ['caption' => 'Rust'])->assertOk();

    $this->actingAs($admin)->deleteJson(galleryUrl($entry['id']))->assertOk();
    $again = addGalleryImage($this, $admin, 9);

    expect($again['caption'])->toBe('')
        ->and($this->actingAs($admin)->getJson(galleryUrl())->json('data'))->toBe([$again]);
});
