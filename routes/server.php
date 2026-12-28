<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Plasma\Http\Controllers\Server\BillingController;
use Plasma\Http\Controllers\Server\ServerAnnouncementController;
use Plasma\Http\Controllers\Server\TrashController;

// Mounted at /api/client/servers/{server}/extensions/plasma-theme. The panel only checks that
// the user can see the server; each action checks its own permission.

Route::get('/announcements', [ServerAnnouncementController::class, 'index'])->name('announcements.index');
Route::get('/billing', [BillingController::class, 'show'])->name('billing.show');
Route::post('/trash', [TrashController::class, 'store'])->name('trash.store');
Route::post('/trash/restore', [TrashController::class, 'restore'])->name('trash.restore');
