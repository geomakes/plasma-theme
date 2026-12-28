<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Plasma\Navigation\DefaultNavigation;

if (! class_exists(DefaultNavigation::class, false)) {
    require_once dirname(__DIR__, 2).'/app/Navigation/DefaultNavigation.php';
}

/*
 * The server sidebar now follows these links. The first defaults listed the categories in another
 * order than the sidebar drew them, so untouched ones are replaced to keep the sidebar as it was.
 */
return new class extends Migration
{
    private const array PREVIOUS = [
        'Overview' => ['/server/$id/dashboard', '/server/$id'],
        'Management' => ['/server/$id/files', '/server/$id/databases', '/server/$id/backups'],
        'Configuration' => ['/server/$id/schedules', '/server/$id/network', '/server/$id/startup'],
        'Access & Logs' => ['/server/$id/users', '/server/$id/activity'],
        'Server' => ['/server/$id/settings'],
    ];

    public function up(): void
    {
        $rows = DB::table(DefaultNavigation::TABLE)->where('scope', 'server')->where('type', '!=', 'badge')->orderBy('order')->get();
        if ($rows->contains(static fn (object $row): bool => ! $row->enabled)) {
            return;
        }

        $current = $rows->whereNull('parent_id')
            ->mapWithKeys(static fn (object $category): array => [
                is_string($category->label) ? $category->label : '' => $rows->where('parent_id', $category->id)->pluck('url')->values()->all(),
            ])
            ->all();

        if ($current === self::PREVIOUS) {
            DefaultNavigation::reset('server');
        }
    }

    /** Both arrangements are valid links; there is nothing to undo. */
    public function down(): void {}
};
