import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { toast, usePanelNavigate } from '@pterodactyl/sdk';
import { describeApiError } from '../../../../core/api/request';
import { Icon } from '../../../../icons';
import { ConfirmDialog } from '../../../../ui/ConfirmDialog';
import {
    deleteInstalledEgg,
    fetchEggCatalog,
    fetchInstalledEggs,
    importCatalogEgg,
    refreshEggCatalog,
    type EggCatalogEntryData,
} from '../../../editorApi';
import { cx } from '../../kit';
import type { SectionProps } from '../../types';
import EggCatalogCard from './EggCatalogCard';
import {
    eggCatalogCategories,
    eggCategoryLabel,
    eggSearchTerms,
    filterEggCatalog,
    installedEggFor,
    sortEggCatalog,
} from './eggCatalogModel';

/*
 * Egg Catalogue — the Stitch screen: header with the live installed/available counts, Sync
 * Catalogue + Import Egg JSON, the search field and category tabs, and the 4-column grid of egg
 * cards. Install imports the egg from the Pterodactyl catalogue; an egg installed in the Panel
 * (matched by name) shows "Installed" and can be deleted from its card.
 */

const CATALOG_QUERY_KEY = ['plasma-editor', 'egg-catalog'] as const;
const INSTALLED_EGGS_QUERY_KEY = ['plasma-editor', 'installed-eggs'] as const;

const OUTLINE_BUTTON =
    'inline-flex h-9 shrink-0 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container px-md font-label text-label-sm text-light-on-surface transition-colors hover:bg-light-surface-container-high disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high';
const PRIMARY_BUTTON =
    'inline-flex h-9 shrink-0 items-center gap-xs rounded-sm bg-light-primary px-lg font-label text-label-sm text-light-on-primary transition-opacity hover:opacity-90 dark:bg-dark-primary dark:text-dark-on-primary';
const SEARCH_FIELD =
    'h-10 w-full rounded-sm border border-light-outline bg-light-surface-container pr-md pl-10 font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:border-dark-primary dark:focus:ring-dark-primary';

export default function EggCatalogueSection({ search }: SectionProps & { readonly full?: boolean }) {
    const queryClient = useQueryClient();
    const navigate = usePanelNavigate();
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [installingId, setInstallingId] = useState<string | null>(null);
    const [removing, setRemoving] = useState<{ readonly entry: EggCatalogEntryData; readonly eggId: number } | null>(
        null
    );

    const catalog = useQuery({
        queryKey: CATALOG_QUERY_KEY,
        queryFn: ({ signal }) => fetchEggCatalog(signal),
    });
    const installed = useQuery({
        queryKey: INSTALLED_EGGS_QUERY_KEY,
        queryFn: ({ signal }) => fetchInstalledEggs(signal),
    });

    const all = useMemo(() => sortEggCatalog(catalog.data ?? []), [catalog.data]);
    const categories = useMemo(() => eggCatalogCategories(catalog.data ?? []), [catalog.data]);
    // A category a fresh catalogue no longer offers falls back to "All".
    const activeCategory = categories.includes(category) ? category : '';
    const terms = useMemo(() => eggSearchTerms(search, query), [search, query]);
    const visible = useMemo(
        () => filterEggCatalog(all, { terms, category: activeCategory }),
        [all, terms, activeCategory]
    );
    const installedEggs = installed.data ?? [];
    const installedCount = installedEggs.length;
    const total = catalog.data?.length ?? 0;

    const sync = useMutation({
        mutationFn: async () => {
            await refreshEggCatalog();
            const result = await catalog.refetch();
            if (result.isError) throw result.error;

            return result.data;
        },
        onSuccess: () => toast.success('Catalogue synced from eggs.pterodactyl.io.'),
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const install = useMutation({
        mutationFn: (entry: EggCatalogEntryData) => importCatalogEgg(entry.id),
        onSuccess: (_imported, entry) => {
            toast.success(`${entry.name} installed.`);
            void queryClient.invalidateQueries({ queryKey: INSTALLED_EGGS_QUERY_KEY });
        },
        onError: (cause) => toast.error(describeApiError(cause)),
        onSettled: () => setInstallingId(null),
    });

    const remove = useMutation({
        mutationFn: (eggId: number) => deleteInstalledEgg(eggId),
        onSuccess: () => {
            toast.success('Egg deleted.');
            setRemoving(null);
            void queryClient.invalidateQueries({ queryKey: INSTALLED_EGGS_QUERY_KEY });
        },
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const startInstall = (entry: EggCatalogEntryData): void => {
        if (install.isPending) return;
        setInstallingId(entry.id);
        install.mutate(entry);
    };

    const tabs: readonly { readonly id: string; readonly label: string }[] = [
        { id: '', label: `All (${total})` },
        ...categories.map((entry) => ({ id: entry, label: eggCategoryLabel(entry) })),
    ];

    return (
        <div className='flex flex-col gap-lg p-lg' data-plasma-eggs=''>
            <header className='flex flex-wrap items-center justify-between gap-md border-b border-light-outline pb-lg dark:border-dark-outline'>
                <div className='flex min-w-0 flex-col gap-xs'>
                    <div className='flex flex-wrap items-baseline gap-md'>
                        <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                            Egg Catalogue
                        </h1>
                        <span className='font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {installed.isSuccess ? installedCount : '…'} installed · {catalog.isSuccess ? total : '…'}{' '}
                            available
                        </span>
                    </div>
                    <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        Install verified Pterodactyl eggs or import a custom JSON definition in one click.
                    </p>
                </div>

                <div className='flex flex-wrap items-center gap-sm'>
                    <button
                        type='button'
                        onClick={() => sync.mutate()}
                        disabled={sync.isPending}
                        aria-busy={sync.isPending || undefined}
                        className={OUTLINE_BUTTON}
                    >
                        <Icon name='refresh' className={cx('text-body-md', sync.isPending && 'animate-spin')} />
                        <span>{sync.isPending ? 'Syncing…' : 'Sync Catalogue'}</span>
                    </button>
                    <button
                        type='button'
                        onClick={() => void navigate({ to: '/panel/eggs' })}
                        className={PRIMARY_BUTTON}
                    >
                        <Icon name='upload_file' className='text-body-md' />
                        <span>Import Egg JSON</span>
                    </button>
                </div>
            </header>

            <div className='flex flex-col gap-md'>
                <div className='relative w-full'>
                    <span className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        <Icon name='search' className='text-title-md' />
                    </span>
                    <input
                        type='search'
                        aria-label='Search eggs'
                        placeholder='Search eggs by name, description or category...'
                        value={query}
                        onChange={(event) => setQuery(event.currentTarget.value)}
                        className={SEARCH_FIELD}
                    />
                </div>

                <nav
                    aria-label='Egg categories'
                    className='flex flex-wrap items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container p-xs dark:border-dark-outline dark:bg-dark-surface-container'
                >
                    {tabs.map((entry) => {
                        const active = entry.id === activeCategory;

                        return (
                            <button
                                key={entry.id === '' ? 'all' : entry.id}
                                type='button'
                                aria-pressed={active}
                                onClick={() => setCategory(entry.id)}
                                className={
                                    active
                                        ? 'h-8 rounded-sm bg-light-surface-container-high px-md font-label text-label-sm text-light-on-surface transition-colors dark:bg-dark-surface-container-high dark:text-dark-on-surface'
                                        : 'h-8 rounded-sm px-md font-label text-label-sm text-light-on-surface-variant transition-colors hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                                }
                            >
                                {entry.label}
                            </button>
                        );
                    })}
                </nav>
            </div>

            {catalog.isPending ? (
                <div
                    role='status'
                    aria-label='Loading the egg catalogue'
                    className='grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-4'
                >
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
                        <div
                            key={index}
                            className='flex h-36 flex-col gap-sm rounded-md border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'
                        >
                            <span className='plasma-skeleton h-4 w-32 rounded-sm' />
                            <span className='plasma-skeleton h-3 w-full rounded-sm' />
                            <span className='plasma-skeleton h-3 w-2/3 rounded-sm' />
                        </div>
                    ))}
                </div>
            ) : catalog.isError ? (
                <div
                    role='alert'
                    className='flex flex-col items-start gap-sm rounded-md border border-light-error/40 bg-light-error/10 p-lg dark:border-dark-error/40 dark:bg-dark-error/10'
                >
                    <p className='font-body text-body-sm text-light-error dark:text-dark-error'>
                        {describeApiError(catalog.error)}
                    </p>
                    <button
                        type='button'
                        onClick={() => void catalog.refetch()}
                        disabled={catalog.isFetching}
                        className={OUTLINE_BUTTON}
                    >
                        Try again
                    </button>
                </div>
            ) : visible.length === 0 ? (
                <div className='flex flex-col items-center gap-sm rounded-md border border-light-outline bg-light-surface-container p-2xl text-center dark:border-dark-outline dark:bg-dark-surface-container'>
                    <span className='text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        <Icon name='egg' className='text-headline-lg' />
                    </span>
                    <p className='font-title text-title-md text-light-on-surface dark:text-dark-on-surface'>
                        No eggs match this category
                    </p>
                    <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        Try another category or import a custom egg JSON definition.
                    </p>
                </div>
            ) : (
                <section
                    aria-label='Eggs list'
                    className='grid grid-cols-1 items-stretch gap-md sm:grid-cols-2 lg:grid-cols-4'
                >
                    {visible.map((entry) => {
                        const installedEgg = installedEggFor(entry, installedEggs);

                        return (
                            <EggCatalogCard
                                key={entry.id}
                                entry={entry}
                                installed={installedEgg !== null}
                                busy={installingId === entry.id}
                                locked={install.isPending && installingId !== entry.id}
                                onInstall={() => startInstall(entry)}
                                {...(installedEgg === null
                                    ? {}
                                    : { onDelete: () => setRemoving({ entry, eggId: installedEgg.id }) })}
                            />
                        );
                    })}
                </section>
            )}

            <ConfirmDialog
                open={removing !== null}
                onClose={() => {
                    if (!remove.isPending) setRemoving(null);
                }}
                title={removing === null ? 'Delete egg?' : `Delete ${removing.entry.name}?`}
                description='The egg is removed from the Panel. Servers that use it keep running but can no longer be created from it.'
                confirmLabel='Delete egg'
                tone='danger'
                pending={remove.isPending}
                onConfirm={() => {
                    if (removing !== null) remove.mutate(removing.eggId);
                }}
            />
        </div>
    );
}
