import { queryClient } from '@pterodactyl/sdk';
import { updateProviderConfig } from './configStore';
import { isRecord } from './records';
import { applySavedThemeSettings, type ThemeValues } from './themeOverlay';

/*
 * What an administrator saves in the Theme Editor, shown without a reload in the page that saved it
 * and in every other tab of the same browser that has the panel open.
 */

const CHANNEL = 'plasma-theme:saved';

/** A save: setting values by key, or `content` when links, announcements or egg images changed. */
interface SavedChange {
    readonly theme?: ThemeValues;
    readonly provider?: ThemeValues;
    readonly content?: true;
}

let channel: BroadcastChannel | null = null;

/** Every theme query except the editor's own, which already follow their mutations. */
function refetchThemeContent(): void {
    void queryClient.invalidateQueries({
        predicate: ({ queryKey: [scope] }) => scope === 'plasma' || scope === 'plasma-theme',
    });
}

function apply(change: SavedChange): void {
    if (change.theme !== undefined) applySavedThemeSettings(change.theme);
    if (change.provider !== undefined) updateProviderConfig(change.provider);
    if (change.content === true) refetchThemeContent();
}

/** Follows the saves of other tabs; `setup` calls it once per page. */
export function listenForSavedSettings(): void {
    if (channel !== null || typeof BroadcastChannel === 'undefined') return;
    channel = new BroadcastChannel(CHANNEL);
    channel.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
        if (!isRecord(data)) return;
        apply({
            ...(isRecord(data.theme) ? { theme: data.theme } : {}),
            ...(isRecord(data.provider) ? { provider: data.provider } : {}),
            ...(data.content === true ? { content: true } : {}),
        });
    });
}

/** Shows a completed save here and in the other tabs. Never pass secrets: every tab receives it. */
export function publishSavedChange(change: SavedChange): void {
    apply(change);
    channel?.postMessage(change);
}
