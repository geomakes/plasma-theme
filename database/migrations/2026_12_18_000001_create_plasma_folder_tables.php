<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('plasma_folders')) {
            Schema::create('plasma_folders', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->unsignedInteger('parent_id')->nullable();
                $table->string('name', 100);
                $table->string('slug', 100)->nullable();
                $table->string('color', 7);
                $table->unsignedInteger('sort_order')->default(0);
                $table->timestamps();

                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
                $table->foreign('parent_id')->references('id')->on('plasma_folders')->cascadeOnDelete();
                $table->unique(['user_id', 'slug']);
            });
        }

        if (! Schema::hasTable('plasma_folder_servers')) {
            Schema::create('plasma_folder_servers', function (Blueprint $table): void {
                $table->unsignedInteger('folder_id');
                $table->unsignedInteger('server_id');
                $table->unsignedInteger('sort_order')->default(0);
                $table->timestamps();

                $table->primary(['folder_id', 'server_id']);
                $table->foreign('folder_id')->references('id')->on('plasma_folders')->cascadeOnDelete();
                $table->foreign('server_id')->references('id')->on('servers')->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('plasma_folder_servers');
        Schema::dropIfExists('plasma_folders');
    }
};
