import RamUpgradeAlert from '../console/RamUpgradeAlert';
import { AnnouncementCards, AnnouncementStrip } from './Announcements';
import type { ServerNoticeSource } from './noticeSource';

/**
 * The server notices in their page position: between the stats row and the page content
 * (console and server dashboard). The same components still render as frame sections on the
 * other server pages (which have no stats row); `serverChrome.tsx` skips those sections on the
 * two screens that mount this block.
 */
export function ServerNotices({ server }: { readonly server: ServerNoticeSource }) {
    return (
        <>
            <AnnouncementStrip source={server} />
            <AnnouncementCards source={server} />
            <RamUpgradeAlert source={server} />
        </>
    );
}
