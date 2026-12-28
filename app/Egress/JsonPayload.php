<?php

declare(strict_types=1);

namespace Plasma\Egress;

use Illuminate\Support\Arr;

/** Typed reads from decoded JSON API payloads; only scalars are ever taken over. */
final class JsonPayload
{
    /** @param array<array-key, mixed> $data */
    public static function text(array $data, string ...$paths): ?string
    {
        foreach ($paths as $path) {
            $value = Arr::get($data, $path);
            if (is_string($value) || is_int($value) || is_float($value)) {
                $text = mb_trim((string) $value);
                if ($text !== '') {
                    return mb_substr($text, 0, 255);
                }
            }
        }

        return null;
    }

    /**
     * @param  array<array-key, mixed>  $data
     * @return array<array-key, mixed>|null
     */
    public static function object(array $data, string $path): ?array
    {
        $value = Arr::get($data, $path);

        return is_array($value) ? $value : null;
    }

    /** WHMCS uses 0000-00-00 for "no date". */
    public static function date(?string $value): ?string
    {
        return $value === null || str_starts_with($value, '0000-00-00') ? null : $value;
    }
}
