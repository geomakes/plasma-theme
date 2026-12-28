import { useId } from 'react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { SearchModal } from './SearchModal';

/**
 * `app.search`: the trigger the shell places over its search field plus the Stitch "Search servers"
 * dialog. The engine model owns the query, the debounced search and the shortcut; the view draws
 * the trigger and the dialog that reads its state.
 */
export default function SearchDialog({ model, className }: ViewProps<'app.search'>) {
    const { t } = useT('search');
    const dialogId = useId();

    return (
        <>
            <button
                type='button'
                data-plasma-search-trigger=''
                aria-label={t('trigger_label')}
                aria-keyshortcuts={model.shortcut.aria}
                aria-haspopup='dialog'
                aria-expanded={model.open}
                aria-controls={model.open ? dialogId : undefined}
                className={className}
                onClick={(event) => {
                    // Focus the trigger before opening so closing can return focus to it even when
                    // the browser does not focus buttons on click.
                    event.currentTarget.focus({ preventScroll: true });
                    model.show();
                }}
            >
                <Icon name='search' />
            </button>
            {model.open && <SearchModal model={model} dialogId={dialogId} />}
        </>
    );
}
