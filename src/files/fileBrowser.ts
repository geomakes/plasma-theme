import type { ViewInput } from '@pterodactyl/sdk/theme';
import { intlLocale } from '../i18n';

/** The panel's file object, as `server.files.details` receives it. */
export type FileObject = ViewInput<'server.files.details'>['file'];

export type FileKind = 'file' | 'directory' | 'archive' | 'symlink';
export type FileViewMode = 'list' | 'grid';
export type FileSortKey = 'name' | 'size' | 'modified';
export type FileSortDirection = 'asc' | 'desc';

export interface FileSort {
    readonly key: FileSortKey;
    readonly direction: FileSortDirection;
}

/** Directories first, then by name: the order the panel's own listing starts in. */
export const DEFAULT_FILE_SORT: FileSort = { key: 'name', direction: 'asc' };

export interface SortableEntry {
    readonly name: string;
    readonly kind: FileKind;
    readonly size: number;
    readonly modifiedAt: string;
}

const ARCHIVE_MIMETYPES = new Set([
    'application/vnd.rar',
    'application/x-rar-compressed',
    'application/x-tar',
    'application/x-br',
    'application/x-bzip2',
    'application/gzip',
    'application/x-gzip',
    'application/x-lzip',
    'application/x-sz',
    'application/x-xz',
    'application/zstd',
    'application/x-zstd',
    'application/zip',
    'application/x-7z-compressed',
]);

/** Mirrors the panel's own classification (is_file / is_symlink / archive MIME types). */
export function kindOfFile(file: FileObject): FileKind {
    const { is_file: isFile, is_symlink: isSymlink, mimetype } = file.attributes;

    if (!isFile) return 'directory';
    if (isSymlink) return 'symlink';

    return ARCHIVE_MIMETYPES.has(mimetype) ? 'archive' : 'file';
}

function compareNames(a: string, b: string): number {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function compareEntries(a: SortableEntry, b: SortableEntry, key: FileSortKey): number {
    if (key === 'name') return compareNames(a.name, b.name);
    if (key === 'size') return a.size - b.size;

    const first = Date.parse(a.modifiedAt);
    const second = Date.parse(b.modifiedAt);

    return (Number.isNaN(first) ? 0 : first) - (Number.isNaN(second) ? 0 : second);
}

/** Sorts folders before files, then by the chosen column; ties fall back to the name. */
export function sortEntries<T extends SortableEntry>(entries: readonly T[], sort: FileSort): T[] {
    const sign = sort.direction === 'asc' ? 1 : -1;

    return [...entries].sort((a, b) => {
        const folder = Number(a.kind !== 'directory') - Number(b.kind !== 'directory');
        if (folder !== 0) return folder;

        const ordered = compareEntries(a, b, sort.key) * sign;

        return ordered !== 0 ? ordered : compareNames(a.name, b.name);
    });
}

export function filterByName<T extends { readonly name: string }>(entries: readonly T[], query: string): T[] {
    const needle = query.trim().toLowerCase();

    return needle === '' ? [...entries] : entries.filter((entry) => entry.name.toLowerCase().includes(needle));
}

/** Clicking the active column flips its direction; a new column starts in its natural direction. */
export function nextSort(current: FileSort, key: FileSortKey): FileSort {
    if (current.key === key) {
        return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
    }

    return { key, direction: key === 'name' ? 'asc' : 'desc' };
}

export type NameProblem = 'required' | 'invalid';

/** A single path segment; the panel refuses separators and dot names server-side as well. */
export function nameProblem(value: string): NameProblem | null {
    const name = value.trim();

    if (name === '') return 'required';
    if (name === '.' || name === '..' || name.includes('/') || name.includes('\\')) return 'invalid';

    return null;
}

/**
 * A move destination is a path relative to the current folder: a new name for one item, or the
 * folder several items move into. The panel's rename endpoint accepts paths up to 2048 characters.
 */
export function moveTargetProblem(value: string): NameProblem | null {
    const target = value.trim();

    if (target === '') return 'required';
    if (target.length > 2048 || target.includes('\\') || target.includes('\0')) return 'invalid';

    return null;
}

/** The panel's chmod endpoint accepts three or four octal digits, such as "755" or "0644". */
export function chmodModeProblem(value: string): NameProblem | null {
    const mode = value.trim();

    if (mode === '') return 'required';
    if (!/^[0-7]{3,4}$/.test(mode)) return 'invalid';

    return null;
}

export interface FormattedDate {
    /** Short column text in the reader's locale, e.g. "12 dic 2026, 16:10". */
    readonly short: string;
    /** Complete timestamp for the hover title and assistive tech. */
    readonly full: string;
}

export function formatModified(iso: string, locale: string): FormattedDate {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return { short: iso, full: iso };

    const tag = intlLocale(locale);

    try {
        return {
            short: new Intl.DateTimeFormat(tag, {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
            }).format(date),
            full: new Intl.DateTimeFormat(tag, { dateStyle: 'full', timeStyle: 'medium' }).format(date),
        };
    } catch {
        return { short: iso, full: iso };
    }
}

/** Human byte size from the panel's own formatter; folders have no meaningful size. */
export function sizeLabel(kind: FileKind, size: number, format: (bytes: number) => string): string {
    return kind === 'directory' ? '—' : format(size);
}
