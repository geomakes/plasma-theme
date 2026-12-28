import { lazyView } from '@pterodactyl/sdk/theme';

/** The schedules area: the list page, the detail page and the blocks that compose them. */
export const schedulesViews = {
    'page.server.schedules': lazyView(() => import('./SchedulesPage')),
    'page.server.schedules.detail': lazyView(() => import('./ScheduleDetailPage')),
    'server.schedules': lazyView(() => import('./ScheduleList')),
    'server.schedule': lazyView(() => import('./ScheduleDetails')),
    'server.schedule.tasks': lazyView(() => import('./ScheduleTasks')),
};
