import { useId } from 'react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { useT } from '../i18n';
import { CopyButton } from '../ui/CopyButton';
import { cn } from '../ui/cn';

const CARD =
    'flex h-fit flex-col gap-md rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container';
const TILE =
    'flex flex-col gap-xs rounded-sm border border-light-outline bg-light-surface-container-high/50 p-md dark:border-dark-outline dark:bg-dark-surface-container-high/50';
const TILE_LABEL =
    'font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant';
const TILE_VALUE = 'break-all font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface';

/** `server.debug`: the Stitch "Server information" card — the node and the server's UUID, copyable. */
export default function ServerDebug({ model, className }: ViewProps<'server.debug'>) {
    const { t } = useT('settings');
    const headingId = useId();

    return (
        <section aria-labelledby={headingId} className={cn(CARD, className)}>
            <h2 id={headingId} className='font-headline text-title-md text-light-on-surface dark:text-dark-on-surface'>
                {t('info_title')}
            </h2>
            <div className={TILE}>
                <span className={TILE_LABEL}>{t('node_label')}</span>
                <span className={TILE_VALUE}>{model.node}</span>
            </div>
            <div className={TILE}>
                <span className={TILE_LABEL}>{t('server_id_label')}</span>
                <div className='flex items-center justify-between gap-sm'>
                    <span className={TILE_VALUE}>{model.uuid}</span>
                    <CopyButton
                        text={model.uuid}
                        label='server ID'
                        className='-my-1 shrink-0'
                        ariaLabel={t('copy_uuid')}
                        copiedMessage={t('copied')}
                        failedMessage={t('copy_failed')}
                    />
                </div>
            </div>
        </section>
    );
}
