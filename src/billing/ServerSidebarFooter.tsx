import type { SdkServer as Server } from '@pterodactyl/sdk';
import { PlayerCount } from '../console/PlayerCount';
import { primaryAddressOf } from '../overview/serverState';
import { BillingCard } from './BillingCard';

/**
 * `server.navigation.after`: the server-scoped sidebar extras. Player count sits here only when
 * its placement is `sidebar`; the billing card shows itself only when enabled for the owner.
 */
export function ServerSidebarFooter({ data }: { readonly data: Server }) {
    return (
        <div className='plasma-sidebar-extras'>
            <PlayerCount address={primaryAddressOf(data) ?? ''} tags={data.attributes.egg_tags} variant='sidebar' />
            <BillingCard server={data} />
        </div>
    );
}
