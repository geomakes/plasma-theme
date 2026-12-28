<?php

declare(strict_types=1);

namespace Plasma\Billing;

use Override;
use Plasma\Egress\EgressException;
use Plasma\Egress\JsonPayload;
use Plasma\Egress\SafeHttpClient;
use Plasma\Settings\PlasmaSettings;
use Plasma\Settings\Setting;

/** Paymenter admin API v1 (JSON:API documents with `included` relationships). */
final readonly class PaymenterBilling implements BillingPlatform
{
    public function __construct(private SafeHttpClient $client, private PlasmaSettings $settings) {}

    #[Override]
    public function name(): string
    {
        return 'paymenter';
    }

    #[Override]
    public function hasCredentials(): bool
    {
        return $this->settings->string(Setting::BillingApiKey) !== '';
    }

    #[Override]
    public function fetch(BillingQuery $query): array
    {
        $document = $this->get($query, '/api/v1/admin/services/'.rawurlencode($query->serviceId), ['include' => 'user,product,invoices,properties']);
        $service = JsonPayload::object($document, 'data') ?? $document;
        $attributes = JsonPayload::object($service, 'attributes') ?? $service;
        $user = $this->included($document, $service, 'user');
        $product = $this->included($document, $service, 'product');
        $plan = $this->included($document, $service, 'plan') ?? $this->plan($query, $attributes, $service, $product);

        $productAttributes = JsonPayload::object($product ?? [], 'attributes') ?? [];
        $planAttributes = JsonPayload::object($plan ?? [], 'attributes') ?? [];
        $price = JsonPayload::text($attributes, 'price', 'amount') ?? JsonPayload::text($planAttributes, 'price');
        $currency = JsonPayload::text($attributes, 'currency_code', 'currency') ?? JsonPayload::text($planAttributes, 'currency_code');
        $expiresAt = JsonPayload::text($attributes, 'expires_at');
        $serviceId = JsonPayload::text($attributes, 'id') ?? JsonPayload::text($service, 'id') ?? $query->serviceId;

        return [
            ...BillingSummary::base($this->name(), $serviceId),
            'productName' => JsonPayload::text($productAttributes, 'name') ?? JsonPayload::text($attributes, 'product_name') ?? 'Billing service',
            'planName' => JsonPayload::text($planAttributes, 'name') ?? JsonPayload::text($attributes, 'plan_name'),
            'status' => JsonPayload::text($attributes, 'status'),
            'amount' => $price === null ? null : mb_trim($price.' '.($currency ?? '')),
            'billingCycle' => BillingCycle::describe($planAttributes) ?? JsonPayload::text($planAttributes, 'billing_cycle', 'period') ?? JsonPayload::text($attributes, 'billing_cycle'),
            'billingEmail' => $query->ownEmailOrNull(JsonPayload::text(JsonPayload::object($user ?? [], 'attributes') ?? [], 'email')),
            'nextDueDate' => JsonPayload::date($expiresAt ?? JsonPayload::text($attributes, 'next_due_date', 'renews_at')),
            'renewsAt' => JsonPayload::date($expiresAt ?? JsonPayload::text($attributes, 'renews_at', 'next_due_date')),
            'expiresAt' => JsonPayload::date($expiresAt),
            'viewUrl' => $query->baseUrl.'/services/'.rawurlencode($serviceId),
        ];
    }

    /**
     * @param  array<array-key, mixed>  $attributes
     * @param  array<array-key, mixed>  $service
     * @param  array<array-key, mixed>|null  $product
     * @return array<array-key, mixed>|null
     */
    private function plan(BillingQuery $query, array $attributes, array $service, ?array $product): ?array
    {
        $planId = JsonPayload::text($attributes, 'plan_id') ?? JsonPayload::text($service, 'relationships.plan.data.id');

        try {
            if ($planId !== null) {
                $document = $this->get($query, '/api/v1/admin/plans/'.rawurlencode($planId));

                return JsonPayload::object($document, 'data') ?? $document;
            }

            $productId = $product === null ? null : (JsonPayload::text($product, 'id') ?? JsonPayload::text($product, 'attributes.id'));
            if ($productId === null) {
                return null;
            }

            $document = $this->get($query, '/api/v1/admin/products/'.rawurlencode($productId), ['include' => 'plans']);
            foreach (JsonPayload::object($document, 'included') ?? [] as $included) {
                if (is_array($included) && in_array($included['type'] ?? null, ['plans', 'plan'], true)) {
                    return $included;
                }
            }
        } catch (EgressException) {
            // The plan only adds detail; the service itself was read.
        }

        return null;
    }

    /**
     * @param  array<array-key, mixed>  $document
     * @param  array<array-key, mixed>  $resource
     * @return array<array-key, mixed>|null
     */
    private function included(array $document, array $resource, string $relationship): ?array
    {
        $type = JsonPayload::text($resource, 'relationships.'.$relationship.'.data.type');
        $id = JsonPayload::text($resource, 'relationships.'.$relationship.'.data.id');
        if ($type === null || $id === null) {
            return null;
        }

        foreach (JsonPayload::object($document, 'included') ?? [] as $included) {
            if (is_array($included) && JsonPayload::text($included, 'type') === $type && JsonPayload::text($included, 'id') === $id) {
                return $included;
            }
        }

        return null;
    }

    /**
     * @param  array<string, scalar>  $query
     * @return array<array-key, mixed>
     */
    private function get(BillingQuery $billing, string $path, array $query = []): array
    {
        return $this->client->getJson($billing->baseUrl.$path, $query, $this->settings->string(Setting::BillingApiKey));
    }
}
