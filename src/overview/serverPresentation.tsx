import { createContext, useContext, type ReactNode } from 'react';

/*
 * The shared `server.stats` and `server.graphs` views read the same models inside two screens:
 * the dashboard (four stat cards, three chart cards) and the console (five stat tiles, the Live
 * usage card). This context carries only that presentation choice; the data and permissions
 * stay with the views' models.
 */

export type ServerPresentation = 'dashboard' | 'console';

const ServerPresentationContext = createContext<ServerPresentation | null>(null);

export function ServerPresentationProvider({
    value,
    children,
}: {
    readonly value: ServerPresentation;
    readonly children: ReactNode;
}) {
    return <ServerPresentationContext value={value}>{children}</ServerPresentationContext>;
}

export function useServerPresentation(fallback: ServerPresentation): ServerPresentation {
    return useContext(ServerPresentationContext) ?? fallback;
}
