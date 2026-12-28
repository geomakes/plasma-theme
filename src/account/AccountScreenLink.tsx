import type { ComponentProps } from 'react';
import type { PanelDestination } from '@pterodactyl/sdk';
import { EXTENSION_ID } from '../core/extension';
import { PanelLink } from '../core/panelHost';
import { isRegisteredScreen } from '../shell/destinations';

export interface AccountScreenLinkProps extends Omit<ComponentProps<'a'>, 'href'> {
    readonly screen: 'security' | 'oauth';
}

/**
 * A link to one of the theme's own account pages (extension.json `ui.screens`). It navigates in place
 * like the panel's pages; without the registered screen it loads the path.
 */
export function AccountScreenLink({ screen, ...props }: AccountScreenLinkProps) {
    const destination: PanelDestination = { extension: EXTENSION_ID, screen: `account-${screen}` };

    return isRegisteredScreen(destination) ? (
        <PanelLink {...props} destination={destination} exact />
    ) : (
        <a {...props} href={`/account/${screen}`} />
    );
}
