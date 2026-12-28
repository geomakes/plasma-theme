import type { IconChoice } from '../links/linkModel';
import { announcementIcon } from '../../../../overview/announcementIcons';

/** The React Query keys shared by the list, the dialog's targets and the live preview. */
export const ANNOUNCEMENT_QUERY_KEY = ['plasma-editor', 'announcements'] as const;
export const TARGETS_QUERY_KEY = ['plasma-editor', 'announcement-targets'] as const;

export interface AnnouncementOption {
    readonly value: string;
    readonly label: string;
}

/** The Stitch "New announcement" form order: Info, Warning, Success, Error. */
export const TYPE_OPTIONS: readonly AnnouncementOption[] = [
    { value: 'info', label: 'Info' },
    { value: 'warning', label: 'Warning' },
    { value: 'success', label: 'Success' },
    { value: 'error', label: 'Error' },
];

/** Stitch labels: Border (split), Solid, Subtle (outline). */
export const VARIATION_OPTIONS: readonly AnnouncementOption[] = [
    { value: 'split', label: 'Border' },
    { value: 'solid', label: 'Solid' },
    { value: 'outline', label: 'Subtle' },
];

export const ANNOUNCEMENT_ICON_NAMES = [
    'bullhorn',
    'announcement',
    'info',
    'info-circle',
    'success',
    'check',
    'check-circle',
    'warning',
    'exclamation-triangle',
    'error',
    'times-circle',
    'tip',
    'lightbulb',
    'lightbulb-o',
] as const;

export const ANNOUNCEMENT_ICON_CHOICES: readonly IconChoice[] = ANNOUNCEMENT_ICON_NAMES.map((name) => ({
    name,
    icon: announcementIcon(name, 'info'),
}));

export const LINK_SHAPE = /^(?:\/(?!\/)\S*|https?:\/\/\S+)$/;

export function optionText(options: readonly AnnouncementOption[], value: string): string {
    return options.find((option) => option.value === value)?.label ?? value;
}

/** ISO timestamp → the `yyyy-mm-ddThh:mm` value of a datetime-local input. */
export function toLocalInput(iso: string | null): string {
    if (iso === null || iso === '') return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const pad = (part: number) => String(part).padStart(2, '0');

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
    if (value.trim() === '') return null;
    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function expiryText(isPermanent: boolean, expiresAt: string | null): string {
    if (isPermanent) return 'Permanent';
    if (expiresAt === null) return 'No expiry';
    const date = new Date(expiresAt);
    if (Number.isNaN(date.getTime())) return 'No expiry';

    return `Expires ${date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;
}

export function targetSummary(nodeIds: readonly number[] | null, eggIds: readonly number[] | null): string {
    const nodes = nodeIds?.length ?? 0;
    const eggs = eggIds?.length ?? 0;
    if (nodes === 0 && eggs === 0) return 'Every node and egg';
    const parts: string[] = [];
    if (nodes > 0) parts.push(nodes === 1 ? '1 node' : `${nodes} nodes`);
    if (eggs > 0) parts.push(eggs === 1 ? '1 egg' : `${eggs} eggs`);

    return parts.join(' · ');
}
