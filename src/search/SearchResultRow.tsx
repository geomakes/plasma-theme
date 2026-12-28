import { PanelLink } from '@pterodactyl/sdk';
import type { AppSearchResult } from '@pterodactyl/sdk/theme';
import { Icon } from '../icons';

/**
 * One server in the search list: the Stitch row with the name, address, 13-character UUID prefix
 * and node badge. The anchor is a listbox option so the keyboard can move `aria-selected` inside
 * the input without taking focus away from it.
 */
export interface SearchResultRowProps {
    readonly result: AppSearchResult;
    readonly id: string;
    readonly active: boolean;
    readonly onActivate: () => void;
    readonly onClose: () => void;
}

const FOCUS_RING =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary';

export function SearchResultRow({ result, id, active, onActivate, onClose }: SearchResultRowProps) {
    const address = result.addresses[0];
    const uuidPrefix = result.uuid.slice(0, 13);

    return (
        <PanelLink
            id={id}
            role='option'
            aria-selected={active}
            tabIndex={-1}
            destination={result.destination}
            data-active={active ? 'true' : undefined}
            onClick={onClose}
            onMouseEnter={onActivate}
            className={[
                'group flex items-center justify-between gap-md rounded border px-md py-sm no-underline transition-all',
                'border-light-outline/80 bg-light-surface-container-high/45 text-light-on-surface',
                'hover:border-light-primary/50 hover:bg-light-surface-container-high',
                'data-[active=true]:border-light-primary/50 data-[active=true]:bg-light-surface-container-high',
                'dark:border-dark-outline/80 dark:bg-dark-surface-container-high/45 dark:text-dark-on-surface',
                'dark:hover:border-dark-primary/50 dark:hover:bg-dark-surface-container-high',
                'dark:data-[active=true]:border-dark-primary/50 dark:data-[active=true]:bg-dark-surface-container-high',
                FOCUS_RING,
            ].join(' ')}
        >
            <div className='flex min-w-0 items-center gap-md'>
                <Icon
                    name='dns'
                    className={[
                        'shrink-0 text-title-md text-light-on-surface-variant transition-colors',
                        'group-hover:text-light-on-surface dark:text-dark-on-surface-variant dark:group-hover:text-dark-on-surface',
                        'group-data-[active=true]:text-light-on-surface dark:group-data-[active=true]:text-dark-on-surface',
                    ].join(' ')}
                />
                <div className='flex min-w-0 flex-col'>
                    <span
                        className={[
                            'truncate font-title text-body-md font-semibold text-light-on-surface transition-colors',
                            'group-hover:text-light-primary-text dark:text-dark-on-surface dark:group-hover:text-dark-primary-text',
                            'group-data-[active=true]:text-light-primary-text dark:group-data-[active=true]:text-dark-primary-text',
                        ].join(' ')}
                    >
                        {result.name}
                    </span>
                    <span className='flex min-w-0 items-center gap-sm truncate font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {address !== undefined && (
                            <>
                                <span className='truncate'>{address}</span>
                                <span aria-hidden='true' className='text-light-outline dark:text-dark-outline'>
                                    •
                                </span>
                            </>
                        )}
                        <span className='truncate'>{uuidPrefix}</span>
                    </span>
                </div>
            </div>
            <div className='flex shrink-0 items-center gap-sm'>
                <span className='rounded-sm border border-light-outline bg-light-surface px-sm py-0.5 font-mono text-mono-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant'>
                    {result.node}
                </span>
                <Icon
                    name='arrow_forward'
                    className={[
                        'text-body-md text-light-on-surface-variant opacity-50 transition-all',
                        'group-hover:translate-x-0.5 group-hover:text-light-primary-text group-hover:opacity-100',
                        'group-data-[active=true]:translate-x-0.5 group-data-[active=true]:text-light-primary-text group-data-[active=true]:opacity-100',
                        'dark:text-dark-on-surface-variant dark:group-hover:text-dark-primary-text dark:group-data-[active=true]:text-dark-primary-text',
                    ].join(' ')}
                />
            </div>
        </PanelLink>
    );
}
