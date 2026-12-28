<?php

declare(strict_types=1);

namespace Plasma\Navigation;

use Illuminate\Support\Facades\DB;

/**
 * The navigation Plasma ships with, per scope. The seed migration loads this file directly
 * (migrations run before the extension's autoloader is registered), so it depends only on
 * the query builder, never on Plasma models.
 */
final class DefaultNavigation
{
    public const string TABLE = 'plasma_links';

    /** Scopes the defaults cover and an admin can reset. */
    public const array SCOPES = ['dashboard', 'account', 'server'];

    /**
     * @return list<array{scope: string, type: string, label: string, url: string, icon: string, children: list<array{label: string, url: string, icon: string, permission: string}>}>
     */
    public static function groups(): array
    {
        return [
            ['scope' => 'dashboard', 'type' => 'link', 'label' => 'Servers', 'url' => '/', 'icon' => 'server', 'children' => []],
            ['scope' => 'dashboard', 'type' => 'link', 'label' => 'Account', 'url' => '/account', 'icon' => 'user-circle', 'children' => []],
            ['scope' => 'account', 'type' => 'link', 'label' => 'Profile', 'url' => '/account', 'icon' => 'user-circle', 'children' => []],
            ['scope' => 'account', 'type' => 'link', 'label' => 'API Credentials', 'url' => '/account/api', 'icon' => 'key', 'children' => []],
            ['scope' => 'account', 'type' => 'link', 'label' => 'SSH Keys', 'url' => '/account/ssh', 'icon' => 'lock', 'children' => []],
            ['scope' => 'account', 'type' => 'link', 'label' => 'Activity', 'url' => '/account/activity', 'icon' => 'line-chart', 'children' => []],
            ['scope' => 'server', 'type' => 'dropdown', 'label' => 'Overview', 'url' => '', 'icon' => 'terminal', 'children' => [
                ['label' => 'Dashboard', 'url' => '/server/$id/dashboard', 'icon' => 'tachometer', 'permission' => ''],
                ['label' => 'Console', 'url' => '/server/$id', 'icon' => 'terminal', 'permission' => ''],
            ]],
            ['scope' => 'server', 'type' => 'dropdown', 'label' => 'Configuration', 'url' => '', 'icon' => 'sliders', 'children' => [
                ['label' => 'Schedules', 'url' => '/server/$id/schedules', 'icon' => 'calendar', 'permission' => 'schedule.*'],
                ['label' => 'Network', 'url' => '/server/$id/network', 'icon' => 'globe', 'permission' => 'allocation.*'],
                ['label' => 'Startup', 'url' => '/server/$id/startup', 'icon' => 'rocket', 'permission' => 'startup.*'],
                ['label' => 'Settings', 'url' => '/server/$id/settings', 'icon' => 'sliders', 'permission' => 'settings.*'],
            ]],
            ['scope' => 'server', 'type' => 'dropdown', 'label' => 'Management', 'url' => '', 'icon' => 'folder-open', 'children' => [
                ['label' => 'Files', 'url' => '/server/$id/files', 'icon' => 'folder-open', 'permission' => 'file.*'],
                ['label' => 'Databases', 'url' => '/server/$id/databases', 'icon' => 'table', 'permission' => 'database.*'],
                ['label' => 'Backups', 'url' => '/server/$id/backups', 'icon' => 'cloud-upload', 'permission' => 'backup.*'],
            ]],
            ['scope' => 'server', 'type' => 'dropdown', 'label' => 'Access & Logs', 'url' => '', 'icon' => 'users', 'children' => [
                ['label' => 'Users', 'url' => '/server/$id/users', 'icon' => 'users', 'permission' => 'user.*'],
                ['label' => 'Activity', 'url' => '/server/$id/activity', 'icon' => 'line-chart', 'permission' => 'activity.*'],
            ]],
        ];
    }

    /** Inserts the defaults once: nothing happens when any default scope already has rows. */
    public static function seedIfEmpty(): void
    {
        if (DB::table(self::TABLE)->whereIn('scope', self::SCOPES)->exists()) {
            return;
        }

        self::insert(null);
    }

    /** Replaces the top-level links (not badges) of one scope with the defaults. */
    public static function reset(string $scope): void
    {
        DB::transaction(static function () use ($scope): void {
            DB::table(self::TABLE)->where('scope', $scope)->whereNull('parent_id')->where('type', '!=', 'badge')->delete();
            self::insert($scope);
        });
    }

    private static function insert(?string $scope): void
    {
        $groups = array_values(array_filter(self::groups(), static fn (array $group): bool => $scope === null || $group['scope'] === $scope));
        $now = now();

        foreach ($groups as $index => $group) {
            $parentId = DB::table(self::TABLE)->insertGetId([
                'type' => $group['type'],
                'scope' => $group['scope'],
                'parent_id' => null,
                'label' => $group['label'],
                'url' => $group['url'],
                'icon' => $group['icon'],
                'new_tab' => false,
                'enabled' => true,
                'permission' => null,
                'order' => $index,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            foreach ($group['children'] as $childIndex => $child) {
                DB::table(self::TABLE)->insert([
                    'type' => 'link',
                    'scope' => $group['scope'],
                    'parent_id' => $parentId,
                    'label' => $child['label'],
                    'url' => $child['url'],
                    'icon' => $child['icon'],
                    'new_tab' => false,
                    'enabled' => true,
                    'permission' => $child['permission'],
                    'order' => $childIndex,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }
    }
}
