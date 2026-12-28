<?php

declare(strict_types=1);

namespace Plasma\Trash;

use Illuminate\Validation\ValidationException;

/**
 * Path rules for the trash: directories are absolute paths inside the server volume with
 * no `.`/`..` traversal, names are single path segments. Anything else is rejected, never
 * silently rewritten.
 */
final class TrashPath
{
    public const string DIRECTORY = 'plasma_trash';

    public const int MAX_NAME_BYTES = 255;

    public const int MAX_DIRECTORY_BYTES = 1024;

    /** "/a/b" form: leading slash, no trailing slash, "/" for the root. */
    public static function directory(string $path): string
    {
        if (mb_strlen($path, '8bit') > self::MAX_DIRECTORY_BYTES || self::hasControlCharacters($path) || str_contains($path, '\\')) {
            throw ValidationException::withMessages(['directory' => 'That folder path is not allowed.']);
        }

        $segments = [];
        foreach (explode('/', $path) as $segment) {
            if ($segment === '' || $segment === '.') {
                continue;
            }

            if ($segment === '..') {
                throw ValidationException::withMessages(['directory' => 'That folder path is not allowed.']);
            }

            $segments[] = $segment;
        }

        return $segments === [] ? '/' : '/'.implode('/', $segments);
    }

    /**
     * @return list<string> distinct, valid single-segment names
     */
    public static function names(mixed $names, int $max): array
    {
        if (! is_array($names) || $names === [] || count($names) > $max) {
            throw ValidationException::withMessages(['files' => sprintf('Choose between 1 and %d items.', $max)]);
        }

        $valid = [];
        foreach ($names as $name) {
            if (! is_string($name) || ! self::isName($name)) {
                throw ValidationException::withMessages(['files' => 'That name cannot be moved to the trash.']);
            }

            $valid[$name] = $name;
        }

        return array_values($valid);
    }

    public static function isName(string $name): bool
    {
        return ! in_array($name, ['', '.', '..'], true)
            && mb_strlen($name, '8bit') <= self::MAX_NAME_BYTES
            && ! str_contains($name, '/') && ! str_contains($name, '\\')
            && ! self::hasControlCharacters($name)
            && mb_check_encoding($name, 'UTF-8');
    }

    public static function isInsideTrash(string $directory): bool
    {
        return $directory === '/'.self::DIRECTORY || str_starts_with($directory, '/'.self::DIRECTORY.'/');
    }

    /** The path of a name in a directory, relative to the volume root (rename API form). */
    public static function join(string $directory, string $name): string
    {
        return $directory === '/' ? $name : mb_ltrim($directory, '/').'/'.$name;
    }

    /**
     * The first free name in the trash: "name", "name (2)", "name (3)"… kept within the
     * name length limit.
     *
     * @param  array<string, true>  $taken
     */
    public static function available(array $taken, string $name): string
    {
        if (! isset($taken[$name])) {
            return $name;
        }

        for ($index = 2; ; $index++) {
            $suffix = ' ('.$index.')';
            $base = mb_strcut($name, 0, self::MAX_NAME_BYTES - mb_strlen($suffix, '8bit'), 'UTF-8');
            if (! isset($taken[$base.$suffix])) {
                return $base.$suffix;
            }
        }
    }

    private static function hasControlCharacters(string $value): bool
    {
        return preg_match('/[\x00-\x1F\x7F]/', $value) === 1;
    }
}
