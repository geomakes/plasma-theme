import { toast } from '@pterodactyl/sdk';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { copyText } from '../ui/clipboard';
import type { ShellMountRefs } from './shellMounts';
import { STATUS_TEXT_CLASS, type SidebarStatus } from './serverStatus';
import { cn } from '../ui/cn';
import { PanelLink } from '../core/panelHost';

/*
 * The server chrome shared by the classic sidebar and the other shell styles: the back link, the
 * copyable address and the power mounts (`server.power` portals into them). The mounts keep the
 * exact classes the sidebar has always used, so the power buttons look the same in every shell.
 */

export function CopyableAddress({ address }: { readonly address: string | null }) {
    const { t } = useT('shell');

    if (address === null) {
        return (
            <p className='truncate font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {t('server_no_address')}
            </p>
        );
    }

    const copy = async () => {
        if (await copyText(address)) toast.success(t('server_copied'));
        else toast.error(t('server_copy_failed'));
    };

    return (
        <button
            type='button'
            onClick={() => void copy()}
            aria-label={t('server_copy_address', { address })}
            className='flex min-h-8 max-w-full items-center gap-1 rounded-sm text-start font-mono text-mono-sm text-light-on-surface-variant transition-colors hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface dark:focus-visible:ring-dark-primary lg:min-h-0'
        >
            <span className='truncate'>{address}</span>
            <Icon name='content_copy' className='shrink-0 text-label-sm' />
        </button>
    );
}

/** The server's "Back to servers" link, drawn in the sidebar header and the server header. */
export function ServerBackLink() {
    const { t } = useT('shell');

    return (
        <PanelLink
            destination={{ to: '/' }}
            aria-label={t('server_back')}
            title={t('server_back')}
            className='inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface dark:focus-visible:ring-dark-primary lg:h-7 lg:w-7'
        >
            <Icon name='arrow_back' className='text-body-md' />
        </PanelLink>
    );
}

/** The two `server.power` mount points; `power_dock` decides which one the power view fills. */
export function ServerPowerMounts({ refs }: { readonly refs: ShellMountRefs }) {
    return (
        <>
            <div ref={refs.sidebarPower} className='plasma-sidebar-power min-w-0' />
            <div ref={refs.topbarPower} className='plasma-sidebar-power plasma-sidebar-power-alt min-w-0' />
        </>
    );
}

/** A server's state as a plain tinted word (`serverSidebarStatus`). */
export function ServerStatusBadge({
    status,
    className,
}: {
    readonly status: SidebarStatus;
    readonly className?: string;
}) {
    return (
        <span role='status' className={cn('font-label text-label-sm', STATUS_TEXT_CLASS[status.tone], className)}>
            {status.label}
        </span>
    );
}
