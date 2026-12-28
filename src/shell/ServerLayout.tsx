import { Suspense } from 'react';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { serverFrameSections } from './serverFrame';
import { cn } from '../ui/cn';

/**
 * `layout.server`: the server area's frame. The Stitch server pages draw their own page header
 * inside the shell's main column, so this layout only adds the server-wide frame sections
 * (announcements strip, floating power dock, RAM alert) and the page; there is no banner and no
 * navigation here — the server sidebar in `layout.app` owns both and renders
 * `server.navigation.before/after` (side console and billing footer).
 *
 * The root is `display: contents`, so the sections and the page are laid out directly in the
 * shell's flex column (the page can grow with `flex-1`, as the console does) while the element
 * still marks the server for styling and tests.
 */
export default function ServerLayout({ model, className, children }: ViewProps<'layout.server'>) {
    return (
        <div className={cn('contents', className)} data-plasma-server={model.identifier}>
            {serverFrameSections('top').map((section) => (
                <Suspense key={section.id} fallback={null}>
                    <section.component server={model} />
                </Suspense>
            ))}
            {serverFrameSections('aboveContent').map((section) => (
                <Suspense key={section.id} fallback={null}>
                    <section.component server={model} />
                </Suspense>
            ))}
            {children}
        </div>
    );
}
