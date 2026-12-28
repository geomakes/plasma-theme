<?php

declare(strict_types=1);

namespace Plasma\Http\Controllers\Server;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Plasma\Billing\BillingLookup;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;

#[Group('Plasma', 'Endpoints of the Plasma theme extension.')]
final readonly class BillingController
{
    public function __construct(private BillingLookup $billing) {}

    #[Endpoint('Show the billing summary of a server', 'Only the server owner may read it (subusers and other admins get 403).')]
    #[Response(['enabled' => true, 'configured' => true, 'platform' => 'whmcs', 'serviceId' => '42', 'productName' => 'Game Server S', 'planName' => 'Monthly', 'status' => 'Active', 'amount' => '9.99', 'billingCycle' => 'Monthly', 'billingEmail' => 'owner@example.com', 'nextDueDate' => '2027-01-18', 'renewsAt' => '2027-01-18', 'expiresAt' => null, 'viewUrl' => 'https://billing.example.com/clientarea.php?action=productdetails&id=42'])]
    #[Response(['error' => 'Only the server owner can see its billing details.'], 403)]
    #[Response(['enabled' => true, 'configured' => true, 'platform' => 'whmcs', 'serviceId' => '42', 'error' => 'The billing system did not respond as expected. Try again in a few minutes.'], 502)]
    public function show(Request $request, Server $server): JsonResponse
    {
        $user = $request->user();
        if (! $user instanceof User || $user->id !== $server->owner_id) {
            return new JsonResponse(['error' => 'Only the server owner can see its billing details.'], JsonResponse::HTTP_FORBIDDEN);
        }

        $result = $this->billing->forServer($server, $user->email);

        return new JsonResponse($result['body'], $result['status']);
    }
}
