import { bytesToString } from '@pterodactyl/sdk';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { formatModified } from './fileBrowser';
import { KIND_COLOR, KIND_ICON } from './filesStyles';
import { cn } from '../ui/cn';

/**
 * `server.files.details`: one entry's icon, name, size and modified time. The list rows wrap it in
 * the entry's link (or a plain div when it cannot be opened); the trash rows use it as is. Column
 * widths match the list header so size and date line up under their headings.
 */
export default function FileDetails({ model, className }: ViewProps<'server.files.details'>) {
    const { locale } = useT('files');
    const date = formatModified(model.modifiedAt, locale);

    return (
        <div className={cn('flex min-w-0 flex-1 items-center gap-md', className)}>
            <Icon name={KIND_ICON[model.kind]} className={cn('shrink-0 text-title-md', KIND_COLOR[model.kind])} />
            <span className='min-w-0 flex-1 truncate font-mono text-mono-sm text-light-on-surface transition-colors duration-state-change ease-state-change group-hover:text-light-primary dark:text-dark-on-surface dark:group-hover:text-dark-primary-text'>
                {model.name}
            </span>
            <span className='hidden w-[16%] shrink-0 truncate font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant sm:block'>
                {model.kind === 'directory' ? '—' : bytesToString(model.size)}
            </span>
            <span
                className='hidden w-[25%] shrink-0 truncate font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant md:block'
                title={date.full}
            >
                {date.short}
            </span>
        </div>
    );
}
