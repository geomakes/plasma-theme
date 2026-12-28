<?php

declare(strict_types=1);

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Plasma\Tests\Support\PanelModels;
use Pterodactyl\Models\Egg;

function eggImageUrl(Egg $egg): string
{
    return '/api/admin/extensions/plasma-theme/egg-images/'.$egg->id;
}

function pngUpload(int $width = 8, int $height = 8): UploadedFile
{
    $image = imagecreatetruecolor($width, $height);
    ob_start();
    imagepng($image);

    return UploadedFile::fake()->createWithContent('cover.png', (string) ob_get_clean());
}

beforeEach(function (): void {
    Storage::fake('plasma-testing');
});

test('an administrator can upload, list and remove an egg image', function (): void {
    $admin = PanelModels::user(true);
    $egg = PanelModels::egg('Paper');

    $url = $this->actingAs($admin)->post(eggImageUrl($egg), ['file' => pngUpload()], ['Accept' => 'application/json'])->assertOk()->json('image');
    expect($url)->toMatch('#^/extension-files/plasma-theme/[a-f0-9]{40}\.png$#');

    $this->actingAs($admin)->getJson('/api/client/extensions/plasma-theme/egg-images')->assertOk()->assertJsonPath('data.'.$egg->uuid, $url);
    $this->actingAs($admin)->deleteJson(eggImageUrl($egg))->assertOk()->assertExactJson(['image' => null]);
    expect(Storage::disk('plasma-testing')->allFiles())->toBe([]);
});

test('SVG, oversized files and AVIF images over 10000 px per side are rejected', function (UploadedFile $file): void {
    $egg = PanelModels::egg();

    $this->actingAs(PanelModels::user(true))->post(eggImageUrl($egg), ['file' => $file], ['Accept' => 'application/json'])->assertUnprocessable();
    expect(Storage::disk('plasma-testing')->allFiles())->toBe([]);
})->with([
    'svg' => fn (): UploadedFile => UploadedFile::fake()->createWithContent('x.svg', '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>'),
    'over 2048 KB' => fn (): UploadedFile => UploadedFile::fake()->createWithContent('big.png', "\x89PNG\r\n\x1a\n".str_repeat("\0", 2049 * 1024)),
    'avif 10001 px wide' => fn (): UploadedFile => UploadedFile::fake()->createWithContent('wide.avif', (string) file_get_contents(__DIR__.'/../Fixtures/too-wide.avif')),
    'html' => fn (): UploadedFile => UploadedFile::fake()->createWithContent('x.png', '<html><script>alert(1)</script></html>'),
]);

test('AVIF and GIF are accepted (panel IMAGES set)', function (): void {
    $egg = PanelModels::egg();
    $gif = imagecreatetruecolor(4, 4);
    ob_start();
    imagegif($gif);
    $gifBytes = (string) ob_get_clean();

    $this->actingAs(PanelModels::user(true))->post(eggImageUrl($egg), ['file' => UploadedFile::fake()->createWithContent('small.avif', (string) file_get_contents(__DIR__.'/../Fixtures/small.avif'))], ['Accept' => 'application/json'])->assertOk();
    $this->actingAs(PanelModels::user(true))->post(eggImageUrl($egg), ['file' => UploadedFile::fake()->createWithContent('a.gif', $gifBytes)], ['Accept' => 'application/json'])->assertOk();
    expect(Storage::disk('plasma-testing')->allFiles())->toHaveCount(1);
});

test('non-administrators cannot manage egg images', function (): void {
    $egg = PanelModels::egg();

    $this->actingAs(PanelModels::user())->post(eggImageUrl($egg), ['file' => pngUpload()], ['Accept' => 'application/json'])->assertForbidden();
    expect(Storage::disk('plasma-testing')->allFiles())->toBe([]);
});

test('guests cannot read the admin egg list', function (): void {
    $this->getJson('/api/admin/extensions/plasma-theme/egg-images')->assertUnauthorized();
});

test('administrators see every egg with its image, replacing one deletes the old file, and others see nothing', function (): void {
    $admin = PanelModels::user(true);
    $with = PanelModels::egg('With image');
    $without = PanelModels::egg('Without image');
    $upload = fn (int $size): string => $this->actingAs($admin)->post(eggImageUrl($with), ['file' => pngUpload($size)], ['Accept' => 'application/json'])->assertOk()->json('image');
    [$old, $new] = [$upload(8), $upload(9)];

    $eggs = collect($this->actingAs($admin)->getJson('/api/admin/extensions/plasma-theme/egg-images')->assertOk()->json('data'));
    expect($new)->not->toBe($old)
        ->and($eggs->firstWhere('id', $with->id))->toMatchArray(['uuid' => $with->uuid, 'name' => 'With image', 'image' => $new])
        ->and($eggs->firstWhere('id', $without->id)['image'])->toBeNull()
        ->and(Storage::disk('plasma-testing')->allFiles())->toHaveCount(1);

    $this->actingAs(PanelModels::user())->getJson('/api/admin/extensions/plasma-theme/egg-images')->assertForbidden();
});
