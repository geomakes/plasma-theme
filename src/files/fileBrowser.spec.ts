import { createTestFileManagerEntry } from '@pterodactyl/sdk/testing';
import { describe, expect, test } from 'vitest';
import {
    chmodModeProblem,
    filterByName,
    formatModified,
    kindOfFile,
    moveTargetProblem,
    nameProblem,
    nextSort,
    sizeLabel,
    sortEntries,
    type FileKind,
    type FileObject,
    type SortableEntry,
} from './fileBrowser';

function fileObject(attributes: Partial<FileObject['attributes']>): FileObject {
    const { file } = createTestFileManagerEntry();

    return {
        ...file,
        attributes: { ...file.attributes, is_file: true, is_symlink: false, mimetype: 'text/plain', ...attributes },
    };
}

function sortable(name: string, overrides: Partial<SortableEntry> = {}): SortableEntry {
    return { name, kind: 'file', size: 0, modifiedAt: '2026-01-01T00:00:00Z', ...overrides };
}

const names = (entries: readonly SortableEntry[]) => entries.map(({ name }) => name);

describe('kindOfFile', () => {
    test.each<[FileKind, Partial<FileObject['attributes']>]>([
        ['directory', { is_file: false, mimetype: 'inode/directory' }],
        ['directory', { is_file: false, is_symlink: true }],
        ['symlink', { is_symlink: true, mimetype: 'application/zip' }],
        ['archive', { mimetype: 'application/zip' }],
        ['archive', { mimetype: 'application/x-7z-compressed' }],
        ['file', { mimetype: 'application/java-archive' }],
    ])('classifies as %s: %o', (kind, attributes) => {
        expect(kindOfFile(fileObject(attributes))).toBe(kind);
    });
});

describe('sortEntries', () => {
    test('orders names naturally, ignoring case, and does not touch the input', () => {
        const entries = [sortable('file10'), sortable('File2'), sortable('alpha')];

        expect(names(sortEntries(entries, { key: 'name', direction: 'asc' }))).toEqual(['alpha', 'File2', 'file10']);
        expect(names(sortEntries(entries, { key: 'name', direction: 'desc' }))).toEqual(['file10', 'File2', 'alpha']);
        expect(names(entries)).toEqual(['file10', 'File2', 'alpha']);
    });

    test('keeps folders first in both directions', () => {
        const entries = [sortable('a', { size: 9 }), sortable('z', { kind: 'directory' }), sortable('b')];

        expect(names(sortEntries(entries, { key: 'size', direction: 'asc' }))).toEqual(['z', 'b', 'a']);
        expect(names(sortEntries(entries, { key: 'size', direction: 'desc' }))).toEqual(['z', 'a', 'b']);
    });

    test('orders by date, treats an unreadable date as the oldest and breaks ties by name', () => {
        const entries = [
            sortable('new', { modifiedAt: '2026-03-01T00:00:00Z' }),
            sortable('tie-b'),
            sortable('broken', { modifiedAt: 'never' }),
            sortable('tie-a'),
        ];

        expect(names(sortEntries(entries, { key: 'modified', direction: 'asc' }))).toEqual([
            'broken',
            'tie-a',
            'tie-b',
            'new',
        ]);
        expect(names(sortEntries(entries, { key: 'modified', direction: 'desc' }))).toEqual([
            'new',
            'tie-a',
            'tie-b',
            'broken',
        ]);
    });
});

describe('filterByName', () => {
    const entries = [sortable('Server.properties'), sortable('ops.json')];

    test('matches part of the name in any case, trimming the query', () => {
        expect(names(filterByName(entries, '  sERVER '))).toEqual(['Server.properties']);
        expect(filterByName(entries, 'missing')).toEqual([]);
    });

    test('returns everything for a blank query', () => {
        expect(filterByName(entries, '   ')).toEqual(entries);
    });
});

describe('nextSort', () => {
    test('flips the active column', () => {
        expect(nextSort({ key: 'size', direction: 'desc' }, 'size')).toEqual({ key: 'size', direction: 'asc' });
        expect(nextSort({ key: 'name', direction: 'asc' }, 'name')).toEqual({ key: 'name', direction: 'desc' });
    });

    test('starts names ascending and sizes and dates descending', () => {
        expect(nextSort({ key: 'size', direction: 'desc' }, 'name')).toEqual({ key: 'name', direction: 'asc' });
        expect(nextSort({ key: 'name', direction: 'asc' }, 'modified')).toEqual({ key: 'modified', direction: 'desc' });
    });
});

describe('nameProblem', () => {
    test('accepts a single path segment, dots and spaces included', () => {
        expect(nameProblem(' .env.example ')).toBeNull();
        expect(nameProblem('my world')).toBeNull();
        expect(nameProblem('...')).toBeNull();
    });

    test('reports a missing name, dot names and separators', () => {
        expect(nameProblem('  ')).toBe('required');
        for (const name of ['.', '..', ' .. ', 'a/b', 'a\\b']) expect(nameProblem(name), name).toBe('invalid');
    });
});

describe('formatModified', () => {
    // Midday mid-month: the day may shift with the machine's time zone, the month and year cannot.
    const iso = '2026-06-15T12:00:00Z';

    test("formats a short and a full date in the reader's language", () => {
        const english = formatModified(iso, 'en');
        const spanish = formatModified(iso, 'es');

        expect(english.short).toMatch(/^Jun 1[56], 2026/);
        expect(english.full).toMatch(/^(Monday|Tuesday), June 1[56], 2026/);
        expect(spanish.short).toMatch(/^1[56] jun 2026/);
        expect(spanish.full).toMatch(/^(lunes|martes), 1[56] de junio de 2026/);
    });

    test('shows the raw value for an unreadable date or an unknown locale', () => {
        expect(formatModified('yesterday', 'en')).toEqual({ short: 'yesterday', full: 'yesterday' });
        expect(formatModified(iso, 'not_a_locale')).toEqual({ short: iso, full: iso });
    });
});

describe('sizeLabel', () => {
    const format = (bytes: number) => `${bytes} bytes`;

    test('formats sizes and leaves folders without one', () => {
        expect(sizeLabel('file', 12, format)).toBe('12 bytes');
        expect(sizeLabel('directory', 4096, format)).toBe('—');
    });
});

describe('moveTargetProblem', () => {
    test('accepts relative paths with forward slashes', () => {
        expect(moveTargetProblem('plugins/world.zip')).toBeNull();
        expect(moveTargetProblem('  archive/alpha.txt  ')).toBeNull();
        expect(moveTargetProblem('..')).toBeNull();
    });

    test('reports a missing target and the paths the panel rejects', () => {
        expect(moveTargetProblem('   ')).toBe('required');
        expect(moveTargetProblem('archive\\alpha.txt')).toBe('invalid');
        expect(moveTargetProblem('archive/\0')).toBe('invalid');
        expect(moveTargetProblem('a'.repeat(2048))).toBeNull();
        expect(moveTargetProblem(`archive/${'a'.repeat(2048)}`)).toBe('invalid');
    });
});

describe('chmodModeProblem', () => {
    test('accepts three or four octal digits, trimmed', () => {
        expect(chmodModeProblem('0644')).toBeNull();
        expect(chmodModeProblem('755')).toBeNull();
        expect(chmodModeProblem(' 0777 ')).toBeNull();
    });

    test('reports a missing mode and anything outside octal digits', () => {
        expect(chmodModeProblem('')).toBe('required');
        expect(chmodModeProblem('   ')).toBe('required');
        expect(chmodModeProblem('64')).toBe('invalid');
        expect(chmodModeProblem('07555')).toBe('invalid');
        expect(chmodModeProblem('0888')).toBe('invalid');
        expect(chmodModeProblem('rwxr-xr-x')).toBe('invalid');
    });
});
