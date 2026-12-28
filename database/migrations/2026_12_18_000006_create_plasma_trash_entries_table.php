<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('plasma_trash_entries')) {
            return;
        }

        // One row per item Plasma moved into a server's trash folder: where it came from and
        // when it was trashed. Purging relies on trashed_at, never on file modification times.
        Schema::create('plasma_trash_entries', function (Blueprint $table): void {
            $table->bigIncrements('id');
            $table->unsignedInteger('server_id');
            $table->string('trash_name', 255);
            $table->string('original_directory', 1024);
            $table->string('original_name', 255);
            $table->timestamp('trashed_at');
            $table->timestamps();

            $table->foreign('server_id')->references('id')->on('servers')->cascadeOnDelete();
            $table->unique(['server_id', 'trash_name'], 'plasma_trash_server_name');
            $table->index('trashed_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('plasma_trash_entries');
    }
};
