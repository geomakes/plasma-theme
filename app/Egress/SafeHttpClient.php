<?php

declare(strict_types=1);

namespace Plasma\Egress;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;

/**
 * The one HTTP client Plasma uses for administrator-configured destinations.
 *
 * Every request: scheme allowed by the policy; host resolved here and every address checked;
 * the connection pinned to a checked address (CURLOPT_RESOLVE) so DNS rebinding cannot swap
 * it; redirects refused (a 3xx is an error, never followed); 3 s connect / 8 s total timeouts;
 * bodies larger than 1 MiB aborted by curl and rejected; only a JSON object is returned.
 */
final readonly class SafeHttpClient
{
    public const int MAX_RESPONSE_BYTES = 1_048_576;

    public const int CONNECT_TIMEOUT_SECONDS = 3;

    public const int TIMEOUT_SECONDS = 8;

    public function __construct(
        private Factory $http,
        private EgressPolicy $policy,
        private HostResolver $resolver,
    ) {}

    /**
     * @param  array<string, scalar>  $query
     * @return array<array-key, mixed>
     */
    public function getJson(string $url, array $query = [], ?string $bearerToken = null): array
    {
        $request = $this->request($url);
        if ($bearerToken !== null) {
            $request = $request->withToken($bearerToken);
        }

        return $this->decode(fn (): Response => $request->get($url, $query));
    }

    /**
     * @param  array<string, scalar>  $form
     * @return array<array-key, mixed>
     */
    public function postFormJson(string $url, array $form): array
    {
        $request = $this->request($url)->asForm();

        return $this->decode(fn (): Response => $request->post($url, $form));
    }

    private function request(string $url): PendingRequest
    {
        $parts = parse_url($url);
        if (! is_array($parts) || ! isset($parts['scheme'], $parts['host']) || isset($parts['user']) || isset($parts['pass'])) {
            throw EgressException::blocked('malformed URL');
        }

        if (! $this->policy->allowsScheme($parts['scheme'])) {
            throw EgressException::blocked('scheme not allowed');
        }

        $host = $parts['host'];
        $port = $parts['port'] ?? (mb_strtolower($parts['scheme']) === 'https' ? 443 : 80);
        $addresses = $this->resolver->resolve($host);
        if ($addresses === []) {
            throw EgressException::blocked('host does not resolve');
        }

        foreach ($addresses as $address) {
            if (! $this->policy->allowsAddress($address)) {
                throw EgressException::blocked('destination address not allowed');
            }
        }

        $pinned = str_contains($addresses[0], ':') ? '['.$addresses[0].']' : $addresses[0];

        return $this->http
            ->withOptions([
                'allow_redirects' => false,
                'connect_timeout' => self::CONNECT_TIMEOUT_SECONDS,
                'timeout' => self::TIMEOUT_SECONDS,
                'curl' => [
                    CURLOPT_RESOLVE => [sprintf('%s:%d:%s', mb_trim($host, '[]'), $port, $pinned)],
                    CURLOPT_MAXFILESIZE_LARGE => self::MAX_RESPONSE_BYTES,
                ],
            ])
            ->acceptJson();
    }

    /**
     * @param  callable(): Response  $send
     * @return array<array-key, mixed>
     */
    private function decode(callable $send): array
    {
        try {
            $response = $send();
        } catch (ConnectionException $connectionException) {
            throw EgressException::failed('connection error, timeout or oversized response', $connectionException);
        }

        if ($response->redirect()) {
            throw EgressException::failed('redirect refused');
        }

        if (! $response->successful()) {
            throw EgressException::failed('HTTP '.$response->status());
        }

        if (mb_strlen($response->body(), '8bit') > self::MAX_RESPONSE_BYTES) {
            throw EgressException::failed('response too large');
        }

        $payload = $response->json();
        if (! is_array($payload)) {
            throw EgressException::failed('response is not a JSON object');
        }

        return $payload;
    }
}
