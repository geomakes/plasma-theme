<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('plasma_oauth_providers')) {
            Schema::create('plasma_oauth_providers', function (Blueprint $table): void {
                $table->increments('id');
                $table->string('provider_key')->unique();
                $table->string('provider_type')->unique();
                $table->text('client_id');
                // Ciphertext of the Eloquent `encrypted` cast (APP_KEY).
                $table->text('client_secret')->nullable();
                // No redirect_uri column: the callback is always /plasma/oauth/{key}/callback.
                $table->boolean('enabled')->default(true);
                $table->unsignedInteger('order')->default(0);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('plasma_user_oauth_identities')) {
            Schema::create('plasma_user_oauth_identities', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->unsignedInteger('oauth_provider_id');
                $table->string('provider_user_id');
                $table->string('provider_email')->nullable();
                $table->string('provider_name')->nullable();
                $table->string('provider_avatar', 2048)->nullable();
                $table->timestamps();

                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
                $table->foreign('oauth_provider_id', 'plasma_oauth_identity_provider_fk')->references('id')->on('plasma_oauth_providers')->cascadeOnDelete();
                $table->unique(['user_id', 'oauth_provider_id'], 'plasma_oauth_user_provider');
                $table->unique(['oauth_provider_id', 'provider_user_id'], 'plasma_oauth_provider_user');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('plasma_user_oauth_identities');
        Schema::dropIfExists('plasma_oauth_providers');
    }
};
