import { LoaderCircle } from 'lucide-react';
import type { EggCatalogEntryData } from '../../../editorApi';
import { Icon } from '../../../../icons';
import { eggCategoryLabel } from './eggCatalogModel';

/*
 * One egg of the Stitch "Egg Catalogue" grid: the name and its category micro-label, the
 * description, the delete action (only for an egg installed in the Panel) and Install Egg /
 * Installed. The card state lives in the section.
 */

const INSTALL_BUTTON =
    'inline-flex h-8 shrink-0 items-center gap-xs rounded-sm border border-light-outline bg-light-surface px-md font-label text-label-sm text-light-on-surface transition-colors hover:border-light-primary hover:bg-light-primary hover:text-dark-on-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-primary dark:hover:bg-dark-primary';
const DELETE_BUTTON =
    'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-light-outline bg-light-surface text-light-on-surface-variant transition-colors hover:border-light-error/50 hover:text-light-error disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:border-dark-error/50 dark:hover:text-dark-error';

export interface EggCatalogCardProps {
    readonly entry: EggCatalogEntryData;
    readonly installed: boolean;
    /** This card's import is running. */
    readonly busy: boolean;
    /** Another egg is being imported, so this card waits. */
    readonly locked: boolean;
    readonly onInstall: () => void;
    /** Removes the installed egg; absent when the catalogue egg is not installed. */
    readonly onDelete?: () => void;
}

/** The small mono category label beside the name ("games" → "Games"). */
function categoryMicroLabel(category: string): string {
    const label = eggCategoryLabel(category).toLowerCase();

    return label;
}

export default function EggCatalogCard({ entry, installed, busy, locked, onInstall, onDelete }: EggCatalogCardProps) {
    const description = entry.description.trim();
    const category = entry.category.trim();

    return (
        <article
            aria-label={entry.name}
            data-egg-catalog={entry.id}
            className='flex h-full min-w-0 flex-col justify-between gap-md overflow-hidden rounded-md border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'
        >
            <div className='flex flex-col gap-sm'>
                <div className='flex items-baseline justify-between gap-sm'>
                    <h2 className='min-w-0 break-words font-title text-label-lg text-light-on-surface dark:text-dark-on-surface'>
                        {entry.name}
                    </h2>
                    {category !== '' && (
                        <span className='shrink-0 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                            {categoryMicroLabel(category)}
                        </span>
                    )}
                </div>
                <p className='font-body text-body-sm break-words text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {description === '' ? 'No description provided.' : description}
                </p>
            </div>

            <div className='flex items-center justify-end gap-xs pt-sm'>
                <button
                    type='button'
                    title={onDelete === undefined ? 'Only installed eggs can be deleted' : 'Delete Egg'}
                    aria-label={`Delete ${entry.name} egg`}
                    disabled={onDelete === undefined}
                    onClick={onDelete}
                    className={DELETE_BUTTON}
                >
                    <Icon name='delete_outline' className='text-body-md' />
                </button>

                {installed ? (
                    <span className='inline-flex h-8 shrink-0 items-center gap-xs rounded-sm bg-light-success/10 px-md font-label text-label-sm text-light-success dark:bg-dark-success/10 dark:text-dark-success'>
                        <Icon name='check' className='text-body-md' />
                        <span>Installed</span>
                    </span>
                ) : (
                    <button
                        type='button'
                        disabled={busy || locked}
                        aria-busy={busy || undefined}
                        onClick={onInstall}
                        className={INSTALL_BUTTON}
                    >
                        {busy ? (
                            <LoaderCircle className='size-4 animate-spin' aria-hidden />
                        ) : (
                            <Icon name='download' className='text-body-md' />
                        )}
                        <span>{busy ? 'Installing…' : 'Install Egg'}</span>
                    </button>
                )}
            </div>
        </article>
    );
}
