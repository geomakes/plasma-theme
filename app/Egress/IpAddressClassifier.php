<?php

declare(strict_types=1);

namespace Plasma\Egress;

/**
 * Decides whether an IP address is a public unicast address on the internet. Everything
 * else (loopback, private, CGNAT, link-local incl. the 169.254.169.254 metadata service,
 * documentation, benchmarking, multicast, reserved, unspecified, unique-local, and IPv6
 * forms that embed or translate IPv4: mapped, compatible, NAT64, 6to4, Teredo) is refused.
 */
final class IpAddressClassifier
{
    /** @var list<string> */
    private const array BLOCKED_V4 = [
        '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12',
        '192.0.0.0/24', '192.0.2.0/24', '192.31.196.0/24', '192.52.193.0/24', '192.88.99.0/24',
        '192.168.0.0/16', '192.175.48.0/24', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24',
        '224.0.0.0/4', '240.0.0.0/4',
    ];

    /** @var list<string> */
    private const array BLOCKED_V6 = [
        '::/96', '::1/128', '::ffff:0:0/96', '64:ff9b::/96', '64:ff9b:1::/48', '100::/64', '2001::/23',
        '2001:db8::/32', '2002::/16', '3fff::/20', '5f00::/16', 'fc00::/7', 'fe80::/10', 'fec0::/10', 'ff00::/8',
    ];

    public static function isPublic(string $ip): bool
    {
        $binary = @inet_pton($ip);
        if ($binary === false) {
            return false;
        }

        $blocked = mb_strlen($binary, '8bit') === 4 ? self::BLOCKED_V4 : self::BLOCKED_V6;
        foreach ($blocked as $cidr) {
            if (self::inRange($binary, $cidr)) {
                return false;
            }
        }

        // Second opinion from PHP's own RFC 6890 table.
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE) !== false;
    }

    private static function inRange(string $binary, string $cidr): bool
    {
        [$network, $bits] = explode('/', $cidr);
        $networkBinary = inet_pton($network);
        if ($networkBinary === false || mb_strlen($networkBinary, '8bit') !== mb_strlen($binary, '8bit')) {
            return false;
        }

        $bits = (int) $bits;
        $fullBytes = intdiv($bits, 8);
        if (strncmp($binary, $networkBinary, $fullBytes) !== 0) {
            return false;
        }

        $remaining = $bits % 8;
        if ($remaining === 0) {
            return true;
        }

        $mask = (0xFF << (8 - $remaining)) & 0xFF;

        return (ord($binary[$fullBytes]) & $mask) === (ord($networkBinary[$fullBytes]) & $mask);
    }
}
