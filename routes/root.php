<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Plasma\Http\Controllers\Root\GalleryController;
use Plasma\Http\Controllers\Root\OAuthController;
use Plasma\Http\Controllers\Root\RegisterController;
use Plasma\PlasmaProvider;

// Mounted at /plasma in the `web` group (session, CSRF on POST), public unless noted.

Route::get('/gallery', [GalleryController::class, 'index'])->name('gallery');
Route::get('/oauth/providers', [OAuthController::class, 'providers'])->name('oauth.providers');
Route::get('/oauth/{provider}', [OAuthController::class, 'redirect'])->where('provider', '[a-z][a-z0-9-]{0,47}')->name('oauth.redirect');
Route::get('/oauth/{provider}/link', [OAuthController::class, 'link'])->where('provider', '[a-z][a-z0-9-]{0,47}')->name('oauth.link');
Route::get('/oauth/{provider}/callback', [OAuthController::class, 'callback'])->where('provider', '[a-z][a-z0-9-]{0,47}')->name('oauth.callback');
Route::post('/register', [RegisterController::class, 'store'])->middleware('throttle:'.PlasmaProvider::REGISTER_LIMITER)->name('register');
