import { CircleCheck, CircleX, Info, Lightbulb, Megaphone, TriangleAlert, type LucideIcon } from 'lucide-react';

export type AnnouncementType = 'info' | 'success' | 'warning' | 'error';

const ICONS: Readonly<Record<string, LucideIcon>> = {
    info: Info,
    'info-circle': Info,
    success: CircleCheck,
    check: CircleCheck,
    'check-circle': CircleCheck,
    warning: TriangleAlert,
    'exclamation-triangle': TriangleAlert,
    error: CircleX,
    'times-circle': CircleX,
    tip: Lightbulb,
    lightbulb: Lightbulb,
    'lightbulb-o': Lightbulb,
    bullhorn: Megaphone,
    announcement: Megaphone,
};

export function announcementType(value: string): AnnouncementType {
    return value === 'success' || value === 'warning' || value === 'error' ? value : 'info';
}

/** The chosen icon when the admin picked a known name, else the glyph of the announcement's type. */
export function announcementIcon(name: string | null, type: string): LucideIcon {
    const key = (name ?? '').trim().toLowerCase();
    // Own names only: the panel also accepts names such as `constructor`, which every object inherits.
    const named = Object.hasOwn(ICONS, key) ? ICONS[key] : undefined;
    if (named !== undefined) return named;
    switch (announcementType(type)) {
        case 'success':
            return CircleCheck;
        case 'warning':
            return TriangleAlert;
        case 'error':
            return CircleX;
        default:
            return Info;
    }
}
