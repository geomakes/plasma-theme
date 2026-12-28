<?php

declare(strict_types=1);

namespace Plasma\Billing;

use Override;
use Plasma\Egress\EgressException;
use Plasma\Egress\JsonPayload;
use Plasma\Egress\SafeHttpClient;
use Plasma\Settings\PlasmaSettings;
use Plasma\Settings\Setting;

/** WHMCS API (POST includes/api.php, actions GetClientsProducts and GetClientsDetails). */
final readonly class WhmcsBilling implements BillingPlatform
{
    public function __construct(private SafeHttpClient $client, private PlasmaSettings $settings) {}

    #[Override]
    public function name(): string
    {
        return 'whmcs';
    }

    #[Override]
    public function hasCredentials(): bool
    {
        return $this->settings->string(Setting::BillingApiIdentifier) !== '' && $this->settings->string(Setting::BillingApiSecret) !== '';
    }

    #[Override]
    public function fetch(BillingQuery $query): array
    {
        $products = $this->call($query, ['action' => 'GetClientsProducts', 'serviceid' => $query->serviceId, 'limitnum' => 1]);
        $list = JsonPayload::object($products, 'products.product') ?? [];
        $product = array_is_list($list) ? ($list[0] ?? null) : $list;
        $viewUrl = $query->baseUrl.'/clientarea.php?action=productdetails&id='.rawurlencode($query->serviceId);

        if (! is_array($product)) {
            return BillingSummary::notFound($this->name(), $query->serviceId, $viewUrl);
        }

        $serviceId = JsonPayload::text($product, 'id') ?? $query->serviceId;

        return [
            ...BillingSummary::base($this->name(), $serviceId),
            'productName' => JsonPayload::text($product, 'name', 'productname', 'groupname') ?? 'Billing service',
            'planName' => JsonPayload::text($product, 'billingcycle'),
            'status' => JsonPayload::text($product, 'status'),
            'amount' => JsonPayload::text($product, 'recurringamount', 'amount', 'firstpaymentamount'),
            'billingCycle' => JsonPayload::text($product, 'billingcycle'),
            'billingEmail' => $query->ownEmailOrNull($this->clientEmail($query, JsonPayload::text($product, 'clientid'))),
            'nextDueDate' => JsonPayload::date(JsonPayload::text($product, 'nextduedate')),
            'renewsAt' => JsonPayload::date(JsonPayload::text($product, 'nextduedate')),
            'expiresAt' => null,
            'viewUrl' => $query->baseUrl.'/clientarea.php?action=productdetails&id='.rawurlencode($serviceId),
        ];
    }

    private function clientEmail(BillingQuery $query, ?string $clientId): ?string
    {
        if ($clientId === null) {
            return null;
        }

        try {
            $client = $this->call($query, ['action' => 'GetClientsDetails', 'clientid' => $clientId]);
        } catch (EgressException) {
            // The e-mail is optional; the product details are still worth showing.
            return null;
        }

        return JsonPayload::text($client, 'client.email', 'email');
    }

    /**
     * @param  array<string, scalar>  $parameters
     * @return array<array-key, mixed>
     */
    private function call(BillingQuery $query, array $parameters): array
    {
        $credentials = array_filter([
            'identifier' => $this->settings->string(Setting::BillingApiIdentifier),
            'secret' => $this->settings->string(Setting::BillingApiSecret),
            'accesskey' => $this->settings->string(Setting::BillingApiKey),
        ], fn (string $value): bool => $value !== '');

        $payload = $this->client->postFormJson($query->baseUrl.'/includes/api.php', [...$credentials, ...$parameters, 'responsetype' => 'json']);
        if (($payload['result'] ?? null) !== 'success') {
            // WHMCS' own message is not passed on: it can echo request details.
            throw EgressException::failed('WHMCS answered with an error');
        }

        return $payload;
    }
}
