import { z } from '../core/zod';
import { useQuery } from '@tanstack/react-query';
import { serverApiPath } from '../core/api/endpoints';
import { getJson } from '../core/api/request';

/** One active announcement for a server, as AnnouncementPresenter::present() returns it. */
export const announcementSchema = z.object({
    id: z.number().int(),
    enabled: z.boolean(),
    variation: z.string(),
    placement: z.string(),
    type: z.string(),
    icon: z.string().nullable(),
    title: z.string().nullable(),
    text: z.string().nullable(),
    button_label: z.string().nullable(),
    button_link: z.string().nullable(),
    is_permanent: z.boolean(),
    expires_at: z.string().nullable(),
    order: z.number().int(),
});

export type Announcement = z.output<typeof announcementSchema>;

const announcementListSchema = z.object({ data: z.array(announcementSchema) });

export async function fetchServerAnnouncements(serverUuid: string): Promise<readonly Announcement[]> {
    const response = await getJson(serverApiPath(serverUuid, 'announcements'), announcementListSchema);

    return response.data;
}

export function announcementsQueryKey(serverUuid: string) {
    return ['plasma', 'announcements', serverUuid] as const;
}

export function useAnnouncements(serverUuid: string) {
    return useQuery({
        queryKey: announcementsQueryKey(serverUuid),
        queryFn: () => fetchServerAnnouncements(serverUuid),
        enabled: serverUuid !== '',
        staleTime: 30_000,
    });
}

/** topbar strips first; everything else sits above the page content. */
export function splitByPlacement(announcements: readonly Announcement[]): {
    readonly strip: readonly Announcement[];
    readonly cards: readonly Announcement[];
} {
    return {
        strip: announcements.filter((announcement) => announcement.placement === 'topbar'),
        cards: announcements.filter((announcement) => announcement.placement !== 'topbar'),
    };
}
