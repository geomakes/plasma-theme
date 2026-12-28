import { describe, expect, test } from 'vitest';
import type { EggCatalogEntryData } from '../../../editorApi';
import {
    eggCatalogCategories,
    eggCategoryLabel,
    eggSearchTerms,
    filterEggCatalog,
    installedEggFor,
    sortEggCatalog,
} from './eggCatalogModel';

const entry = (name: string, category: string, description = ''): EggCatalogEntryData => ({
    id: name.toLowerCase(),
    name,
    description,
    category,
    source_url: '',
});

const RUST = entry('Rust', 'games', 'Survival server');
const BUN = entry('Bun', 'generic', 'A JavaScript runtime');
const BARE = entry('Bare', '');
const ALL = [RUST, BUN, BARE];

test('sorting is by name and leaves the catalogue it was given alone', () => {
    const catalog = [...ALL];

    expect(sortEggCatalog(catalog).map(({ name }) => name)).toEqual(['Bare', 'Bun', 'Rust']);
    expect(catalog).toEqual(ALL);
});

test('categories keep the catalogue order, once each and without the blank one', () => {
    expect(eggCatalogCategories([...ALL, entry('Paper', 'games')])).toEqual(['games', 'generic']);
});

test.each([
    ['games', 'Games'],
    ['voice', 'Voice'],
    ['', ''],
])('the category %j reads %j', (category, label) => {
    expect(eggCategoryLabel(category)).toBe(label);
});

describe('filterEggCatalog', () => {
    const names = (search: string, category = '') =>
        filterEggCatalog(ALL, { terms: eggSearchTerms(search), category }).map(({ name }) => name);

    test('every word has to appear in the name, description or category', () => {
        expect(names('')).toEqual(['Rust', 'Bun', 'Bare']);
        expect(names('  SURVIVAL   games ')).toEqual(['Rust']);
        expect(names('survival generic')).toEqual([]);
    });

    test('the category narrows the search', () => {
        expect(names('', 'generic')).toEqual(['Bun']);
        expect(names('rust', 'generic')).toEqual([]);
    });
});

test('an installed egg is matched by its whole name, whatever the case', () => {
    const installed = [
        { id: 1, name: 'Rust Autowipe' },
        { id: 2, name: ' RUST ' },
    ];

    expect(installedEggFor(RUST, installed)).toEqual({ id: 2, name: ' RUST ' });
    expect(installedEggFor(BUN, installed)).toBeNull();
});
