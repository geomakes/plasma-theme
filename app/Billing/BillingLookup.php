<?php

declare(strict_types=1);

namespace Plasma\Billing;

use Illuminate\Contracts\Cache\Repository as Cache;
use Illuminate\Support\Facades\Log;
use Plasma\Egress\EgressException;
use Plasma\PlasmaExtension;
use Plasma\Security\UrlPolicy;
use Plasma\Settings\PlasmaSettings;
use Plasma\Settings\Setting;
use Pterodactyl\Models\Server;

/**
 * Reads the billing summary of a server's service (`servers.external_id`) from the
 * configured platform. Answers are cached for 5 minutes, failures for 60 seconds so a
 * broken upstream is not hammered.
 */
final readonly class BillingLookup
{
    private const int SUCCESS_TTL = 300;

    private const int FAILURE_TTL = 60;

    public function __construct(
        private PlasmaSettings $settings,
        private WhmcsBilling $whmcs,
        private PaymenterBilling $paymenter,
        private Cache $cache,
    ) {}

    /** @return array{status: int, body: array<string, string|bool|null>} */
    public function forServer(Server $server, string $ownerEmail): array
    {
        $platform = $this->settings->string(Setting::BillingPlatform) === 'paymenter' ? $this->paymenter : $this->whmcs;
        $enabled = $this->settings->bool(Setting::BillingEnabled);
        $baseUrl = mb_rtrim($this->settings->string(Setting::BillingUrl), '/');
        $urlAllowed = $baseUrl !== '' && UrlPolicy::isBillingEndpoint($baseUrl);
        $serviceId = mb_trim($server->external_id ?? '');

        if (! $enabled || ! $urlAllowed || $serviceId === '') {
            return ['status' => 200, 'body' => BillingSummary::disabled($platform->name(), $enabled && $urlAllowed)];
        }

        if (! $platform->hasCredentials()) {
            return ['status' => 200, 'body' => BillingSummary::notConfigured($platform->name(), $serviceId)];
        }

        $key = sprintf('%s:billing:%s:%d:%s', PlasmaExtension::KEY_PREFIX, $platform->name(), $server->id, hash('sha256', $serviceId.'|'.$baseUrl));
        $cached = $this->cache->get($key);
        if (is_array($cached) && isset($cached['status'], $cached['body'])) {
            /** @var array{status: int, body: array<string, string|bool|null>} $cached */
            return $cached;
        }

        try {
            $result = ['status' => 200, 'body' => $platform->fetch(new BillingQuery($baseUrl, $serviceId, $ownerEmail))];
            $this->cache->put($key, $result, self::SUCCESS_TTL);
        } catch (EgressException $egressException) {
            // The message is a fixed description; no URL, credential or upstream body is logged.
            Log::warning('Plasma could not load billing details.', ['server_id' => $server->id, 'platform' => $platform->name(), 'reason' => $egressException->getMessage()]);
            $result = ['status' => 502, 'body' => BillingSummary::unavailable($platform->name(), $serviceId)];
            $this->cache->put($key, $result, self::FAILURE_TTL);
        }

        return $result;
    }
}
