<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('plasma_links')) {
            return;
        }

        Schema::create('plasma_links', function (Blueprint $table): void {
            $table->bigIncrements('id');
            $table->string('type', 20)->default('link');
            $table->string('scope', 20)->default('always');
            $table->unsignedBigInteger('parent_id')->nullable();
            $table->string('label', 100);
            $table->string('url', 500);
            $table->string('icon', 50)->nullable();
            $table->boolean('new_tab')->default(false);
            $table->boolean('enabled')->default(true);
            $table->string('permission', 80)->nullable();
            $table->integer('order')->default(0);
            $table->string('badge_text', 24)->nullable();
            $table->string('badge_background', 7)->nullable();
            $table->string('badge_color', 7)->nullable();
            $table->string('badge_icon', 50)->nullable();
            $table->timestamps();

            $table->foreign('parent_id')->references('id')->on('plasma_links')->cascadeOnDelete();
            $table->index(['scope', 'parent_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('plasma_links');
    }
};
