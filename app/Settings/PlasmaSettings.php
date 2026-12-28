<?php

declare(strict_types=1);

namespace Plasma\Settings;

use LogicException;
use Plasma\PlasmaExtension;
use Pterodactyl\Services\Extensions\ExtensionSettingsDefinition;
use Pterodactyl\Services\Extensions\ExtensionSettingsRegistry;

/**
 * Typed read access to Plasma's provider settings, normalised by their definitions
 * (secrets come back decrypted; they must never be logged or returned).
 */
final readonly class PlasmaSettings
{
    public function __construct(private ExtensionSettingsRegistry $registry) {}

    public function string(Setting $setting): string
    {
        $value = $this->definition()->get($setting->value);

        return is_string($value) ? mb_trim($value) : '';
    }

    public function bool(Setting $setting): bool
    {
        return $this->definition()->get($setting->value) === true;
    }

    public function int(Setting $setting): int
    {
        $value = $this->definition()->get($setting->value);

        return is_int($value) ? $value : 0;
    }

    private function definition(): ExtensionSettingsDefinition
    {
        return $this->registry->get(PlasmaExtension::ID)
            ?? throw new LogicException('Plasma settings are read before the extension registered them.');
    }
}
