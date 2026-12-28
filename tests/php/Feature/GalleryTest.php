<?php

declare(strict_types=1);

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Plasma\PlasmaExtension;
use Plasma\Settings\Setting;
use Plasma\Tests\Support\PanelModels;
use Pterodactyl\Services\Extensions\ExtensionRepository;

function galleryArtUpload(int $side = 8): UploadedFile
{
    $image = imagecreatetruecolor($side, $side);
    ob_start();
    imagepng($image);

    return UploadedFile::fake()->createWithContent('art.png', (string) ob_get_clean());
}

test('the login gallery is public and lists only eggs with an image, ordered by name', function (): void {
    $zeta = PanelModels::egg('Zeta');
    $alpha = PanelModels::egg('Alpha');
    PanelModels::egg('No image');
    $settings = resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID);
    $settings->set('egg_image.'.$zeta->uuid, str_repeat('a', 40).'.png');
    $settings->set('egg_image.'.$alpha->uuid, str_repeat('b', 40).'.webp');
    $settings->setSecret(Setting::CaptchaSecretKey->value, 'captcha-secret-value');

    $response = $this->getJson('/plasma/gallery')->assertOk();

    expect($response->json('data'))->toBe([
        ['id' => $alpha->uuid, 'name' => 'Alpha', 'image' => '/extension-files/plasma-theme/'.str_repeat('b', 40).'.webp'],
        ['id' => $zeta->uuid, 'name' => 'Zeta', 'image' => '/extension-files/plasma-theme/'.str_repeat('a', 40).'.png'],
    ])->and($response->getContent())->not->toContain('captcha-secret-value')->not->toContain('No image');
});

test('the login gallery is an empty list when no image was uploaded', function (): void {
    $this->getJson('/plasma/gallery')->assertOk()->assertExactJson(['data' => []]);
});

test('art uploaded in the Theme Editor replaces the egg covers and carries no caption', function (): void {
    Storage::fake('plasma-testing');
    $egg = PanelModels::egg('Alpha');
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->set('egg_image.'.$egg->uuid, str_repeat('a', 40).'.png');
    $admin = PanelModels::user(true);
    $upload = fn (int $side): array => $this->actingAs($admin)
        ->post('/api/admin/extensions/plasma-theme/login-gallery', ['file' => galleryArtUpload($side)], ['Accept' => 'application/json'])
        ->assertCreated()->json('data');

    [$first, $second] = [$upload(8), $upload(9)];

    expect($this->getJson('/plasma/gallery')->assertOk()->json('data'))->toBe([
        ['id' => $first['id'], 'name' => null, 'image' => $first['image']],
        ['id' => $second['id'], 'name' => null, 'image' => $second['image']],
    ]);
});
