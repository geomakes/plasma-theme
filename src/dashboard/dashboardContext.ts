import { createContext, useContext } from 'react';
import type { SdkServer as Server } from '@pterodactyl/sdk';

/*
 * What the dashboard list offers its server cards beyond the `dashboard.serverCard` model. The
 * card view declares only the `server` input, so the "Move to folder" action travels by context
 * and is simply absent when a card is rendered somewhere else.
 */

export interface DashboardRowActions {
    /** Opens the move dialog for this server; absent outside the dashboard list. */
    readonly requestMove?: (server: Server) => void;
}

export const DashboardRowContext = createContext<DashboardRowActions>({});

export function useDashboardRowActions(): DashboardRowActions {
    return useContext(DashboardRowContext);
}
