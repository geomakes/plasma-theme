<?php

declare(strict_types=1);

namespace Plasma\Billing;

/** Response shapes of the billing card (the frontend contract). */
final class BillingSummary
{
    /** @return array<string, string|bool|null> */
    public static function disabled(string $platform, bool $configured): array
    {
        return ['enabled' => false, 'configured' => $configured, 'platform' => $platform];
    }

    /** @return array<string, string|bool|null> */
    public static function notConfigured(string $platform, string $serviceId): array
    {
        return ['enabled' => true, 'configured' => false, 'platform' => $platform, 'serviceId' => $serviceId];
    }

    /** @return array<string, string|bool|null> */
    public static function base(string $platform, string $serviceId): array
    {
        return ['enabled' => true, 'configured' => true, 'platform' => $platform, 'serviceId' => $serviceId];
    }

    /** @return array<string, string|bool|null> */
    public static function notFound(string $platform, string $serviceId, string $viewUrl): array
    {
        return [...self::base($platform, $serviceId), 'productName' => 'No matching billing service', 'status' => 'unknown', 'viewUrl' => $viewUrl];
    }

    /** @return array<string, string|bool|null> */
    public static function unavailable(string $platform, string $serviceId): array
    {
        return [...self::base($platform, $serviceId), 'error' => 'The billing system did not respond as expected. Try again in a few minutes.'];
    }
}
