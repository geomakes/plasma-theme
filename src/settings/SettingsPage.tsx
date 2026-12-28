import { useState, type KeyboardEvent } from 'react';
import { useCurrentServer, useServerPermission } from '@pterodactyl/sdk';
import { View, type ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon, type SymbolName } from '../icons';
import { ServerPageFooter, useServerPageTitle } from '../databases/pageChrome';
import { cn } from '../ui/cn';

type TabId = 'general' | 'sftp' | 'danger';

interface TabDefinition {
    readonly id: TabId;
    readonly icon: SymbolName;
    readonly label: string;
    readonly danger?: boolean;
}

const TAB_ID = (id: TabId) => `plasma-settings-tab-${id}`;
const PANEL_ID = (id: TabId) => `plasma-settings-panel-${id}`;

const TAB_ACTIVE =
    'flex h-9 items-center gap-xs rounded-sm bg-light-primary px-md font-label text-label-md text-light-on-primary transition-colors duration-state-change ease-state-change dark:bg-dark-primary dark:text-dark-on-primary';
const TAB_IDLE =
    'flex h-9 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container px-md font-label text-label-md transition-colors duration-state-change ease-state-change dark:border-dark-outline dark:bg-dark-surface-container';

/**
 * `page.server.settings`: the Stitch Settings screen with its horizontal sections (General, SFTP
 * access, Danger zone). The general panel pairs the server details form with the server
 * information card; the other panels render the SFTP and reinstall views. SFTP and Danger are
 * left out when the account lacks `file.sftp` / `settings.reinstall` (the views hide themselves
 * too); outside a live server context — fixtures, plain renders — all available tabs are shown.
 */
export default function SettingsPage({ className }: ViewProps<'page.server.settings'>) {
    const { t } = useT('settings');
    useServerPageTitle(t('title'));
    const server = useCurrentServer();
    const canSftp = useServerPermission('file.sftp');
    const canReinstall = useServerPermission('settings.reinstall');
    const [active, setActive] = useState<TabId>('general');

    const tabs: TabDefinition[] = [{ id: 'general', icon: 'edit', label: t('tab_general') }];
    if (server === undefined || canSftp) tabs.push({ id: 'sftp', icon: 'folder_shared', label: t('tab_sftp') });
    if (server === undefined || canReinstall)
        tabs.push({ id: 'danger', icon: 'warning', label: t('tab_danger'), danger: true });

    const current: TabId = tabs.some((tab) => tab.id === active) ? active : 'general';

    const move = (event: KeyboardEvent<HTMLButtonElement>, tab: TabDefinition) => {
        const index = tabs.findIndex((entry) => entry.id === tab.id);
        let next: TabDefinition | undefined;

        if (event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
        else if (event.key === 'ArrowLeft') next = tabs[(index - 1 + tabs.length) % tabs.length];
        else if (event.key === 'Home') next = tabs[0];
        else if (event.key === 'End') next = tabs[tabs.length - 1];
        if (next === undefined) return;

        event.preventDefault();
        setActive(next.id);
        document.getElementById(TAB_ID(next.id))?.focus();
    };

    return (
        <div className={cn('flex min-w-0 flex-1 flex-col gap-lg', className)} data-plasma-settings=''>
            <header className='flex flex-col gap-md border-b border-light-outline pb-md dark:border-dark-outline'>
                <div>
                    <h1 className='font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'>
                        {t('title')}
                    </h1>
                    <p className='font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        {t('subtitle')}
                    </p>
                </div>

                <div role='tablist' aria-label={t('tabs_label')} className='flex flex-wrap items-center gap-xs'>
                    {tabs.map((tab) => {
                        const selected = tab.id === current;

                        return (
                            <button
                                key={tab.id}
                                type='button'
                                role='tab'
                                id={TAB_ID(tab.id)}
                                aria-selected={selected}
                                aria-controls={PANEL_ID(tab.id)}
                                tabIndex={selected ? 0 : -1}
                                onClick={() => setActive(tab.id)}
                                onKeyDown={(event) => move(event, tab)}
                                className={cn(
                                    selected
                                        ? TAB_ACTIVE
                                        : cn(
                                              TAB_IDLE,
                                              tab.danger === true
                                                  ? 'text-light-error hover:bg-light-error/10 dark:text-dark-primary-text dark:hover:bg-dark-error/10'
                                                  : 'text-light-on-surface-variant hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                                          )
                                )}
                            >
                                <Icon name={tab.icon} className='text-body-md' />
                                <span>{tab.label}</span>
                            </button>
                        );
                    })}
                </div>
            </header>

            {current === 'general' && (
                <div
                    role='tabpanel'
                    id={PANEL_ID('general')}
                    aria-labelledby={TAB_ID('general')}
                    className='grid grid-cols-1 gap-lg lg:grid-cols-3'
                >
                    <div className='min-w-0 lg:col-span-2'>
                        <View name='server.rename' />
                    </div>
                    <div className='min-w-0'>
                        <View name='server.debug' />
                    </div>
                </div>
            )}

            {current === 'sftp' && (
                <div role='tabpanel' id={PANEL_ID('sftp')} aria-labelledby={TAB_ID('sftp')} className='min-w-0'>
                    <View name='server.sftp' />
                </div>
            )}

            {current === 'danger' && (
                <div role='tabpanel' id={PANEL_ID('danger')} aria-labelledby={TAB_ID('danger')} className='min-w-0'>
                    <View name='server.reinstall' />
                </div>
            )}
            <ServerPageFooter />
        </div>
    );
}
