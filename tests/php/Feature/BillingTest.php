<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Plasma\Egress\HostResolver;
use Plasma\PlasmaExtension;
use Plasma\Settings\Setting;
use Plasma\Tests\Support\PanelModels;
use Plasma\Tests\Support\StaticHostResolver;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Extensions\ExtensionRepository;

function configureWhmcs(string $url = 'https://billing.example.com'): void
{
    $settings = resolve(ExtensionRepository::class)->settings(PlasmaExtension::ID);
    $settings->setMany([Setting::BillingEnabled->value => true, Setting::BillingPlatform->value => 'whmcs', Setting::BillingUrl->value => $url]);
    $settings->setSecret(Setting::BillingApiIdentifier->value, 'whmcs-identifier-123');
    $settings->setSecret(Setting::BillingApiSecret->value, 'whmcs-secret-456');
}

function billingUrl(Server $server): string
{
    return '/api/client/servers/'.$server->uuid.'/extensions/plasma-theme/billing';
}

test("the owner sees the billing summary; the billing e-mail is shown only when it is the owner's", function (): void {
    configureWhmcs();
    $owner = PanelModels::user();
    $server = PanelModels::server($owner, ['external_id' => '42']);
    Http::fake(['billing.example.com/includes/api.php' => Http::sequence()
        ->push(['result' => 'success', 'products' => ['product' => [['id' => 42, 'clientid' => 7, 'name' => 'Game S', 'status' => 'Active', 'recurringamount' => '9.99', 'billingcycle' => 'Monthly', 'nextduedate' => '2027-01-18']]]])
        ->push(['result' => 'success', 'client' => ['email' => 'someone-else@example.com']])]);

    $this->actingAs($owner)->getJson(billingUrl($server))
        ->assertOk()
        ->assertJsonPath('productName', 'Game S')
        ->assertJsonPath('status', 'Active')
        ->assertJsonPath('billingEmail', null)
        ->assertJsonPath('viewUrl', 'https://billing.example.com/clientarea.php?action=productdetails&id=42');
});

test('subusers and other administrators cannot read billing details', function (): void {
    configureWhmcs();
    $server = PanelModels::server(null, ['external_id' => '42']);
    Http::fake();

    $this->actingAs(PanelModels::subuser($server, ['control.console', 'file.read']))->getJson(billingUrl($server))->assertForbidden();
    $this->actingAs(PanelModels::user(true))->getJson(billingUrl($server))->assertForbidden();
    Http::assertNothingSent();
});

test('upstream errors answer 502 with a fixed message: no upstream text, URL or secret is echoed or logged', function (): void {
    configureWhmcs();
    $owner = PanelModels::user();
    $server = PanelModels::server($owner, ['external_id' => '42']);
    Http::fake(['*' => Http::response(['result' => 'error', 'message' => 'Invalid IP 10.0.0.5 for whmcs-secret-456'])]);
    Log::spy();

    $response = $this->actingAs($owner)->getJson(billingUrl($server))->assertStatus(502)
        ->assertJsonPath('error', 'The billing system did not respond as expected. Try again in a few minutes.');

    expect($response->getContent())->not->toContain('10.0.0.5')->not->toContain('whmcs-secret-456');
    Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context): bool => ! str_contains((string) json_encode($context), 'whmcs-secret-456')
        && ! str_contains((string) json_encode($context), 'billing.example.com'))->once();
});

test('a billing URL pointing at an internal address is never contacted', function (): void {
    configureWhmcs('https://intranet.example.com');
    $owner = PanelModels::user();
    $server = PanelModels::server($owner, ['external_id' => '42']);
    app()->instance(HostResolver::class, new StaticHostResolver(['*' => ['192.168.0.10']]));
    Http::fake();

    $this->actingAs($owner)->getJson(billingUrl($server))->assertStatus(502);
    Http::assertNothingSent();
});

test('an http billing URL stored before the https rule is treated as not configured', function (): void {
    configureWhmcs('http://billing.example.com');
    $owner = PanelModels::user();
    $server = PanelModels::server($owner, ['external_id' => '42']);
    Http::fake();

    $this->actingAs($owner)->getJson(billingUrl($server))->assertOk()->assertExactJson(['enabled' => false, 'configured' => false, 'platform' => 'whmcs']);
    Http::assertNothingSent();
});

test('the settings form refuses non-https or credentialed billing URLs', function (string $url): void {
    $this->actingAs(PanelModels::user(true))
        ->patchJson('/api/admin/extensions/plasma-theme/settings', [Setting::BillingUrl->value => $url])
        ->assertUnprocessable();
})->with(['http://billing.example.com', 'https://user:pass@billing.example.com', 'javascript:alert(1)', 'https://billing.example.com/?x=1']);
