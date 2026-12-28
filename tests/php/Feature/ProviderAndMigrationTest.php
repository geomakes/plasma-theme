<?php

declare(strict_types=1);

use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Plasma\PlasmaExtension;
use Plasma\Settings\Setting;
use Plasma\Theme\FaviconHeadTags;
use Plasma\Theme\SeoHeadTags;
use Plasma\Tests\Support\PanelModels;
use Pterodactyl\Services\Extensions\ExtensionRepository;
use Pterodactyl\Services\Extensions\ExtensionSettingsRegistry;

test('the 32 provider settings are registered; guests get only the three sign-in values and secrets never reach a browser', function (): void {
    $definition = resolve(ExtensionSettingsRegistry::class)->get(PlasmaExtension::ID);
    expect($definition)->not->toBeNull();
    $store = resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID);
    foreach ([Setting::BillingApiKey, Setting::BillingApiIdentifier, Setting::BillingApiSecret, Setting::CaptchaSecretKey] as $secret) {
        $store->setSecret($secret->value, 'secret-'.$secret->value);
    }

    $schema = collect($definition->schema());
    $signedIn = $definition->frontendConfig();
    $guests = $definition->frontendConfig(true);

    expect($schema)->toHaveCount(32)
        ->and($schema->where('field', 'password')->pluck('input')->sort()->values()->all())->toBe(['billing_api_identifier', 'billing_api_key', 'billing_api_secret', 'captcha_secret_key'])
        ->and(array_keys((array) $guests))->toEqualCanonicalizing(['registration_enabled', 'captcha_provider', 'captcha_site_key', 'site_name', 'copyright_text'])
        ->and(json_encode($signedIn))->not->toContain('secret-');
});

test('the trash purge command is registered and scheduled hourly', function (): void {
    expect(Artisan::all())->toHaveKey(PlasmaExtension::ID.':purge-trash');

    $events = collect(resolve(Schedule::class)->events())->filter(fn ($event): bool => str_contains((string) $event->command, PlasmaExtension::ID.':purge-trash'));
    expect($events)->toHaveCount(1)->and($events->first()->expression)->toBe('0 * * * *');
});

test('the favicon head tags point at the uploaded theme favicon', function (): void {
    resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID)->set('theme.favicon', str_repeat('c', 40).'.png');

    expect(resolve(FaviconHeadTags::class)->tags())->toBe([
        ['tag' => 'link', 'rel' => 'icon', 'href' => '/extension-files/plasma-theme/'.str_repeat('c', 40).'.png'],
        ['tag' => 'link', 'rel' => 'shortcut icon', 'href' => '/extension-files/plasma-theme/'.str_repeat('c', 40).'.png'],
        ['tag' => 'link', 'rel' => 'apple-touch-icon', 'href' => '/extension-files/plasma-theme/'.str_repeat('c', 40).'.png'],
    ]);
});

test('without a favicon the tab icon is the uploaded logo, the dark one first', function (): void {
    $settings = resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID);
    $settings->set('theme.logo_light', str_repeat('b', 40).'.webp');
    expect(resolve(FaviconHeadTags::class)->tags()[0]['href'])->toEndWith(str_repeat('b', 40).'.webp');

    $settings->set('theme.logo_dark', str_repeat('a', 40).'.svg');
    expect(resolve(FaviconHeadTags::class)->tags()[0]['href'])->toEndWith(str_repeat('a', 40).'.svg');
});

test('a sign-in page loaded right after an image changes points at the new file, never at the deleted one', function (): void {
    Storage::fake('plasma-testing');
    $admin = PanelModels::user(true);
    $image = '/api/admin/themes/plasma-theme/settings/favicon/image';
    $icon = function (): string {
        auth()->forgetGuards();
        preg_match('/<link rel="shortcut icon" href="([^"]+)"/', (string) $this->get('/auth/login')->assertOk()->getContent(), $match);

        return basename($match[1] ?? '');
    };
    $upload = function (string $colour) use ($admin, $image): string {
        $canvas = imagecreatetruecolor(16, 16);
        imagefill($canvas, 0, 0, (int) hexdec($colour));
        ob_start();
        imagepng($canvas);
        $file = UploadedFile::fake()->createWithContent('icon.png', (string) ob_get_clean());
        $settings = collect($this->actingAs($admin)->post($image, ['file' => $file], ['Accept' => 'application/json'])->assertOk()->json('data'));

        return basename((string) data_get($settings->first(fn (array $setting): bool => data_get($setting, 'attributes.key', data_get($setting, 'key')) === 'favicon'), 'attributes.value', ''));
    };

    expect($icon())->toBe('plasma-logo-32.png');
    $first = $upload('ff0000');
    expect($first)->not->toBe('')->and($icon())->toBe($first);
    $second = $upload('00ff00');
    expect($second)->not->toBe($first)->and($icon())->toBe($second);
    $this->actingAs($admin)->deleteJson($image)->assertOk();
    expect($icon())->toBe('plasma-logo-32.png');
});

test('without an uploaded favicon the head tags point at the Plasma logo of the build', function (): void {
    $tags = resolve(FaviconHeadTags::class)->tags();

    expect(array_column($tags, 'rel'))->toBe(['icon', 'icon', 'shortcut icon', 'apple-touch-icon'])
        ->and(array_map(basename(...), array_column($tags, 'href')))->toBe(['plasma-logo-32.png', 'plasma-logo.svg', 'plasma-logo-32.png', 'plasma-logo-180.png']);
    foreach ($tags as $tag) {
        expect($tag['href'])->toStartWith('/assets/extensions/plasma-theme/');
    }
});

test('the SEO head tags follow the theme SEO settings', function (): void {
    $settings = resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID);
    $settings->set('theme.seo_meta_title', 'Plasma Panel');
    $settings->set('theme.seo_meta_description', 'Game hosting control panel');
    $settings->set('theme.seo_indexing', false);

    expect(resolve(SeoHeadTags::class)->tags())->toBe([
        ['tag' => 'meta', 'name' => 'description', 'content' => 'Game hosting control panel'],
        ['tag' => 'meta', 'property' => 'og:title', 'content' => 'Plasma Panel'],
        ['tag' => 'meta', 'name' => 'twitter:title', 'content' => 'Plasma Panel'],
        ['tag' => 'meta', 'property' => 'og:description', 'content' => 'Game hosting control panel'],
        ['tag' => 'meta', 'name' => 'twitter:description', 'content' => 'Game hosting control panel'],
        ['tag' => 'meta', 'name' => 'googlebot', 'content' => 'noindex, nofollow'],
    ]);
});

test('running every Plasma migration again changes nothing (guards and the seed are idempotent)', function (): void {
    $before = DB::table('plasma_links')->count();
    $deleted = DB::table('migrations')->where('migration', 'like', '%plasma%')->delete();

    $exit = Artisan::call('migrate', ['--force' => true, '--realpath' => true, '--path' => realpath(__DIR__.'/../../../database/migrations')]);

    expect($deleted)->toBe(8)
        ->and($exit)->toBe(0)
        ->and(DB::table('migrations')->where('migration', 'like', '%plasma%')->count())->toBe(8)
        ->and(DB::table('plasma_links')->count())->toBe($before)
        // 10 top-level defaults + 11 links inside the four server dropdowns.
        ->and($before)->toBe(21);
});

/** @param array<string, string> $overrides */
function storedLightPaletteAfterMigration(array $overrides = []): array
{
    $settings = resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID);
    $previous = [
        'theme.light_primary' => '#046960', 'theme.light_secondary' => '#4f548f', 'theme.light_neutral' => '#dce0e9',
        'theme.light_base' => '#151924', 'theme.light_muted' => '#575c69', 'theme.light_inverted' => '#ffffff',
        'theme.light_background' => '#f4f6fa', 'theme.light_background_secondary' => '#fdfdfe',
    ];
    foreach ([...$previous, ...$overrides] as $key => $colour) {
        $settings->set($key, $colour);
    }

    (require __DIR__.'/../../../database/migrations/2026_12_23_000007_update_plasma_light_palette.php')->up();

    return DB::table('extension_settings')->where('extension', PlasmaExtension::ID)->whereIn('key', array_keys($previous))
        ->pluck('value', 'key')->map(fn (string $value): mixed => json_decode($value, true))->all();
}

test('a stored light palette that is still the old default becomes the manifest default', function (): void {
    $manifest = json_decode((string) file_get_contents(__DIR__.'/../../../extension.json'), true);
    $expected = [];
    foreach (['primary', 'secondary', 'neutral', 'base', 'muted', 'inverted', 'background', 'background_secondary'] as $role) {
        $expected['theme.light_'.$role] = $manifest['theme']['settings']['light_'.$role]['default'];
    }

    expect(storedLightPaletteAfterMigration())->toEqual($expected);
});

test('a customised light palette is left alone', function (): void {
    $palette = storedLightPaletteAfterMigration(['theme.light_primary' => '#123456']);

    expect($palette['theme.light_primary'])->toBe('#123456')
        ->and($palette['theme.light_background'])->toBe('#f4f6fa');
});

/** The server links Plasma seeded before the navigation followed them. */
function seedPreviousServerLinks(): void
{
    DB::table('plasma_links')->where('scope', 'server')->delete();
    $row = static fn (array $values): array => [
        'type' => 'link', 'scope' => 'server', 'parent_id' => null, 'url' => '', 'icon' => 'x', 'new_tab' => false, 'enabled' => true,
        'permission' => null, 'order' => 0, 'created_at' => now(), 'updated_at' => now(), ...$values,
    ];
    $tree = [
        'Overview' => ['/dashboard', ''], 'Management' => ['/files', '/databases', '/backups'],
        'Configuration' => ['/schedules', '/network', '/startup'], 'Access & Logs' => ['/users', '/activity'], 'Server' => ['/settings'],
    ];
    $order = 6;
    foreach ($tree as $label => $pages) {
        $parent = DB::table('plasma_links')->insertGetId($row(['type' => 'dropdown', 'label' => $label, 'order' => $order++]));
        foreach ($pages as $index => $page) {
            DB::table('plasma_links')->insert($row(['label' => $page, 'url' => '/server/$id'.$page, 'parent_id' => $parent, 'order' => $index]));
        }
    }
}

/** @return list<string> */
function serverCategoriesAfterMigration(): array
{
    (require __DIR__.'/../../../database/migrations/2026_12_23_000008_arrange_plasma_server_links.php')->up();

    return DB::table('plasma_links')->where('scope', 'server')->whereNull('parent_id')->orderBy('order')->pluck('label')->all();
}

test('untouched server links take the order the sidebar already shows', function (): void {
    seedPreviousServerLinks();

    expect(serverCategoriesAfterMigration())->toBe(['Overview', 'Configuration', 'Management', 'Access & Logs']);
});

test('server links an administrator changed keep his arrangement', function (): void {
    seedPreviousServerLinks();
    DB::table('plasma_links')->where('url', '/server/$id/files')->update(['enabled' => false]);

    expect(serverCategoriesAfterMigration())->toBe(['Overview', 'Management', 'Configuration', 'Access & Logs', 'Server']);
});
