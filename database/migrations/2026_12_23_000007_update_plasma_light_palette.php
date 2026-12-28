<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/*
 * The Theme Editor stores every colour on save, so a panel that saved any setting keeps the old
 * teal light palette as if it had been chosen. Only an untouched palette moves to the new defaults:
 * one customised light colour leaves all of them alone.
 */
return new class extends Migration
{
    /** Setting key => [old default, new default]. */
    private const array PALETTE = [
        'theme.light_primary' => ['#046960', '#b31919'],
        'theme.light_secondary' => ['#4f548f', '#04628a'],
        'theme.light_neutral' => ['#dce0e9', '#dfe2e7'],
        'theme.light_base' => ['#151924', '#14171c'],
        'theme.light_muted' => ['#575c69', '#565c67'],
        'theme.light_inverted' => ['#ffffff', '#ffffff'],
        'theme.light_background' => ['#f4f6fa', '#f5f6f8'],
        'theme.light_background_secondary' => ['#fdfdfe', '#ffffff'],
    ];

    public function up(): void
    {
        $stored = DB::table('extension_settings')
            ->where('extension', 'plasma-theme')
            ->where('scope', 'global')
            ->whereIn('key', array_keys(self::PALETTE))
            ->pluck('value', 'key');

        foreach ($stored as $key => $value) {
            $colour = is_string($value) ? json_decode($value, true) : null;
            if (! is_string($colour) || mb_strtolower($colour) !== self::PALETTE[$key][0]) {
                return;
            }
        }

        foreach ($stored->keys() as $key) {
            DB::table('extension_settings')
                ->where('extension', 'plasma-theme')
                ->where('scope', 'global')
                ->where('key', $key)
                ->update(['value' => json_encode(self::PALETTE[$key][1], JSON_THROW_ON_ERROR), 'updated_at' => now()]);
        }
    }

    /** The previous values are not restored: they cannot be told apart from a deliberate choice. */
    public function down(): void {}
};
