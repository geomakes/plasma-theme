<?php

declare(strict_types=1);

namespace Plasma\Theme;

use Illuminate\Foundation\Http\Events\RequestHandled;
use Plasma\PlasmaExtension;
use Pterodactyl\Services\Extensions\ExtensionHeadTags;

/**
 * Forgets the panel's cached head tags as soon as an administrator changes the theme settings.
 * Replacing an image deletes the previous file, so for the rest of that minute every freshly loaded
 * page (the sign-in one above all) would point its tab icon at a file that is gone.
 */
final readonly class FreshHeadTags
{
    public function __construct(private ExtensionHeadTags $headTags) {}

    public function handle(RequestHandled $event): void
    {
        if (! $event->request->isMethodSafe() && $event->request->is('api/admin/themes/'.PlasmaExtension::ID.'/settings*')) {
            $this->headTags->forget(PlasmaExtension::ID);
        }
    }
}
