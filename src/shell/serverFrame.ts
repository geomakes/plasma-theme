import type { ComponentType } from 'react';
import type { ServerLayoutModel } from '@pterodactyl/sdk/theme';

/*
 * Sections other areas add around every server page (e.g. announcements and the RAM alert of the
 * console area). Register them in the theme's `setup` with a `React.lazy` component; the server layout
 * renders them in order inside a Suspense boundary, above the page and inside the page landmark.
 */

export type ServerFramePlacement = 'top' | 'aboveContent';

export interface ServerFrameSectionProps {
    readonly server: ServerLayoutModel;
}

export interface ServerFrameSection {
    readonly id: string;
    readonly placement: ServerFramePlacement;
    readonly component: ComponentType<ServerFrameSectionProps>;
}

const sections: ServerFrameSection[] = [];

/** Adds a section once; registering the same id again replaces it (setup may run again in tests). */
export function registerServerFrameSection(section: ServerFrameSection): void {
    const existing = sections.findIndex((entry) => entry.id === section.id);

    if (existing === -1) sections.push(section);
    else sections[existing] = section;
}

export function serverFrameSections(placement: ServerFramePlacement): readonly ServerFrameSection[] {
    return sections.filter((section) => section.placement === placement);
}
