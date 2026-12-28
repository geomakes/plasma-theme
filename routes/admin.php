<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Plasma\Http\Controllers\Admin\AnnouncementController;
use Plasma\Http\Controllers\Admin\EggImageController;
use Plasma\Http\Controllers\Admin\LinkController;
use Plasma\Http\Controllers\Admin\LoginGalleryController;
use Plasma\Http\Controllers\Admin\OAuthProviderController;
use Plasma\LoginGallery\LoginGallery;

// Mounted at /api/admin/extensions/plasma-theme (root administrators only).

Route::get('/announcements', [AnnouncementController::class, 'index'])->name('announcements.index');
Route::get('/announcements/targets', [AnnouncementController::class, 'targets'])->name('announcements.targets');
Route::post('/announcements', [AnnouncementController::class, 'store'])->name('announcements.store');
Route::put('/announcements/{announcement}', [AnnouncementController::class, 'update'])->whereNumber('announcement')->name('announcements.update');
Route::delete('/announcements/{announcement}', [AnnouncementController::class, 'destroy'])->whereNumber('announcement')->name('announcements.destroy');

Route::get('/egg-images', [EggImageController::class, 'index'])->name('egg-images.index');
Route::post('/egg-images/{egg:id}', [EggImageController::class, 'store'])->whereNumber('egg')->name('egg-images.store');
Route::delete('/egg-images/{egg:id}', [EggImageController::class, 'destroy'])->whereNumber('egg')->name('egg-images.destroy');

Route::get('/login-gallery', [LoginGalleryController::class, 'index'])->name('login-gallery.index');
Route::post('/login-gallery', [LoginGalleryController::class, 'store'])->name('login-gallery.store');
Route::patch('/login-gallery/{image}', [LoginGalleryController::class, 'update'])->where('image', LoginGallery::ID_PATTERN)->name('login-gallery.update');
Route::delete('/login-gallery/{image}', [LoginGalleryController::class, 'destroy'])->where('image', LoginGallery::ID_PATTERN)->name('login-gallery.destroy');

Route::get('/links', [LinkController::class, 'index'])->name('links.index');
Route::post('/links', [LinkController::class, 'store'])->name('links.store');
Route::post('/links/reorder', [LinkController::class, 'reorder'])->name('links.reorder');
Route::post('/links/reset', [LinkController::class, 'reset'])->name('links.reset');
Route::put('/links/{link}', [LinkController::class, 'update'])->whereNumber('link')->name('links.update');
Route::delete('/links/{link}', [LinkController::class, 'destroy'])->whereNumber('link')->name('links.destroy');

Route::get('/oauth', [OAuthProviderController::class, 'index'])->name('oauth.index');
Route::post('/oauth', [OAuthProviderController::class, 'store'])->name('oauth.store');
Route::post('/oauth/reorder', [OAuthProviderController::class, 'reorder'])->name('oauth.reorder');
Route::put('/oauth/{oauthProvider}', [OAuthProviderController::class, 'update'])->whereNumber('oauthProvider')->name('oauth.update');
Route::delete('/oauth/{oauthProvider}', [OAuthProviderController::class, 'destroy'])->whereNumber('oauthProvider')->name('oauth.destroy');
