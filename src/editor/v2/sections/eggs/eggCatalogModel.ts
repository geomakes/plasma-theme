import type { EggCatalogEntryData, InstalledEgg } from '../../../editorApi';

/*
 * Pure rules of the Stitch "Egg Catalogue": the order the cards are shown in, the category tabs
 * the filter offers, what a search shows and how a catalogue egg is matched to an egg installed
 * in the Panel (so its card shows "Installed" and can be deleted).
 */

/** Splits the search inputs into lower-case terms; every term has to appear in an egg. */
export function eggSearchTerms(...searches: readonly string[]): readonly string[] {
    return searches.flatMap((search) => search.trim().toLowerCase().split(/\s+/)).filter((term) => term !== '');
}

/** Alphabetical by name: the upstream index groups eggs by category, not fully sorted. */
export function sortEggCatalog(entries: readonly EggCatalogEntryData[]): readonly EggCatalogEntryData[] {
    return [...entries].sort((left, right) => left.name.localeCompare(right.name));
}

/** The categories the catalogue actually contains, in catalogue order; blank categories are skipped. */
export function eggCatalogCategories(entries: readonly EggCatalogEntryData[]): readonly string[] {
    return [...new Set(entries.map((entry) => entry.category).filter((category) => category !== ''))];
}

const CATEGORY_LABELS: Readonly<Record<string, string>> = {
    games: 'Games',
    applications: 'Applications',
    generic: 'Generic',
};

/** Friendly tab / micro-label for a catalogue category ("games" → "Games"). */
export function eggCategoryLabel(category: string): string {
    if (category === '') return '';
    return CATEGORY_LABELS[category] ?? category.charAt(0).toUpperCase() + category.slice(1);
}

export interface EggCatalogFilter {
    readonly terms: readonly string[];
    /** `''` shows every category. */
    readonly category: string;
}

/** Name, description and category are searched; every term must appear and the category must match. */
export function filterEggCatalog(
    entries: readonly EggCatalogEntryData[],
    filter: EggCatalogFilter
): readonly EggCatalogEntryData[] {
    return entries.filter((entry) => {
        if (filter.category !== '' && entry.category !== filter.category) return false;
        if (filter.terms.length === 0) return true;

        const haystack = `${entry.name} ${entry.description} ${entry.category}`.toLowerCase();

        return filter.terms.every((term) => haystack.includes(term));
    });
}

function normalizeEggName(name: string): string {
    return name.trim().toLowerCase();
}

/**
 * The catalogue entry → the egg installed in the Panel that came from it: imported eggs keep the
 * catalogue name, so a case-insensitive name match is the link the API allows.
 */
export function installedEggFor(entry: EggCatalogEntryData, installed: readonly InstalledEgg[]): InstalledEgg | null {
    const wanted = normalizeEggName(entry.name);

    return installed.find((egg) => normalizeEggName(egg.name) === wanted) ?? null;
}
