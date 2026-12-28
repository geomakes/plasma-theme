<?php

declare(strict_types=1);

namespace Plasma;

/**
 * The single source of the extension identifier. It must equal the manifest `id`
 * (extension.json) and the package directory name; the provider asserts this at boot.
 */
final class PlasmaExtension
{
    public const string ID = 'plasma-theme';

    /** Prefix for cache keys, session keys and other runtime identifiers. */
    public const string KEY_PREFIX = 'plasma';

    /** The top-level URL prefix claimed in the manifest's `routes.root` (`/plasma/...`). */
    public const string ROOT_PREFIX = 'plasma';
}
