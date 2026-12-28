import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { serverBackupsQueryOptions, useCurrentServerUuid } from '@pterodactyl/sdk';
import type { BackupListModel } from '@pterodactyl/sdk/theme';

const ACTIVE_INTERVAL = 2_000;
const IDLE_INTERVAL = 30_000;
/** How long a new backup may take to reach the list before the polling slows down again. */
const EXPECTED_WINDOW = 15_000;

/**
 * Keeps the backup list current by polling the panel's own query. The panel refetches the list after
 * a creation, but its handler for the "backup completed" event cancels that request: a backup that
 * finishes within it never shows, and one whose event is missed stays in progress until a reload.
 * Returns the function to call once a backup has been requested.
 */
export function useLiveBackups(model: BackupListModel): () => void {
    const uuid = useCurrentServerUuid() ?? '';
    const [expected, setExpected] = useState(0);
    const active = expected > 0 || model.backups.some((backup) => backup.completedAt === null);

    const { refetch } = useQuery({
        ...serverBackupsQueryOptions(uuid, model.pagination.page),
        enabled: uuid !== '',
        refetchInterval: active ? ACTIVE_INTERVAL : IDLE_INTERVAL,
    });

    useEffect(() => {
        if (expected === 0) return undefined;
        const timer = window.setTimeout(() => setExpected(0), EXPECTED_WINDOW);

        return () => window.clearTimeout(timer);
    }, [expected]);

    return () => {
        setExpected((count) => count + 1);
        void refetch();
    };
}
