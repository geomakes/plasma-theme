<?php

declare(strict_types=1);

use Illuminate\Validation\ValidationException;
use Plasma\Trash\TrashPath;

test('normalises a folder path to its canonical absolute form', function (string $given, string $expected): void {
    expect(TrashPath::directory($given))->toBe($expected);
})->with([
    ['/', '/'],
    ['', '/'],
    ['/plugins', '/plugins'],
    ['/plugins/', '/plugins'],
    ['plugins/world', '/plugins/world'],
    ['/a//b/./c/', '/a/b/c'],
]);

test('rejects traversal sequences, backslashes and control characters in folder paths', function (string $given): void {
    expect(fn (): string => TrashPath::directory($given))->toThrow(ValidationException::class);
})->with([
    '/../etc',
    '/a/../../b',
    '..',
    '/a\\b',
    "/a\nb",
    '/a'."\x00".'b',
    str_repeat('/x', 600),
]);

test('a name is a single, safe path segment', function (string $name, bool $valid): void {
    expect(TrashPath::isName($name))->toBe($valid);
})->with([
    ['server.properties', true],
    ['folder with spaces', true],
    ['übung.txt', true],
    ['', false],
    ['.', false],
    ['..', false],
    ['a/b', false],
    ['a\\b', false],
    ["a\nb", false],
    [str_repeat('a', 256), false],
    [str_repeat('a', 255), true],
]);

test('names() returns distinct valid names and refuses empty or oversized selections', function (): void {
    expect(TrashPath::names(['a.txt', 'a.txt', 'b.txt'], 10))->toBe(['a.txt', 'b.txt']);

    expect(fn (): array => TrashPath::names([], 10))->toThrow(ValidationException::class)
        ->and(fn (): array => TrashPath::names(['a', 'b', 'c'], 2))->toThrow(ValidationException::class)
        ->and(fn (): array => TrashPath::names(['../x'], 10))->toThrow(ValidationException::class)
        ->and(fn (): array => TrashPath::names('not-an-array', 10))->toThrow(ValidationException::class);
});

test('only paths inside the trash directory are treated as trash', function (): void {
    expect(TrashPath::isInsideTrash('/plasma_trash'))->toBeTrue()
        ->and(TrashPath::isInsideTrash('/plasma_trash/plugins'))->toBeTrue()
        ->and(TrashPath::isInsideTrash('/plasma_trash_evil'))->toBeFalse()
        ->and(TrashPath::isInsideTrash('/plugins'))->toBeFalse()
        ->and(TrashPath::isInsideTrash('/'))->toBeFalse();
});

test('available() finds a free collision-safe name', function (): void {
    expect(TrashPath::available([], 'config.yml'))->toBe('config.yml')
        ->and(TrashPath::available(['config.yml' => true], 'config.yml'))->toBe('config.yml (2)')
        ->and(TrashPath::available(['config.yml' => true, 'config.yml (2)' => true], 'config.yml'))->toBe('config.yml (3)')
        ->and(TrashPath::join('/plugins', 'old.jar'))->toBe('plugins/old.jar')
        ->and(TrashPath::join('/', 'x.txt'))->toBe('x.txt');
});
