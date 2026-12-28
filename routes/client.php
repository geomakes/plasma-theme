<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Plasma\Http\Controllers\Client\EggImageMapController;
use Plasma\Http\Controllers\Client\FolderController;
use Plasma\Http\Controllers\Client\NavigationController;
use Plasma\Http\Controllers\Client\OAuthIdentityController;
use Plasma\Http\Controllers\Client\ServerSwitcherController;

// Mounted at /api/client/extensions/plasma-theme (any signed-in user or client API key).
// No route here declares {server}: that name would trigger the panel's server access stack.

Route::get('/links', [NavigationController::class, 'index'])->name('links.index');
Route::get('/egg-images', [EggImageMapController::class, 'index'])->name('egg-images.index');
Route::get('/servers', [ServerSwitcherController::class, 'index'])->name('servers.index');

Route::get('/folders', [FolderController::class, 'index'])->name('folders.index');
Route::post('/folders', [FolderController::class, 'store'])->name('folders.store');
Route::get('/folders/{folder}', [FolderController::class, 'show'])->whereNumber('folder')->name('folders.show');
Route::put('/folders/{folder}', [FolderController::class, 'update'])->whereNumber('folder')->name('folders.update');
Route::delete('/folders/{folder}', [FolderController::class, 'destroy'])->whereNumber('folder')->name('folders.destroy');
Route::post('/folders/{folder}/servers', [FolderController::class, 'addServer'])->whereNumber('folder')->name('folders.servers.store');
Route::delete('/folders/{folder}/servers/{serverId}', [FolderController::class, 'removeServer'])->whereNumber(['folder', 'serverId'])->name('folders.servers.destroy');

Route::get('/oauth/identities', [OAuthIdentityController::class, 'index'])->name('oauth.identities.index');
Route::delete('/oauth/identities/{identity}', [OAuthIdentityController::class, 'destroy'])->whereNumber('identity')->name('oauth.identities.destroy');
