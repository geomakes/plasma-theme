import type { ExtensionSetupContext, ExtensionTableRows } from '@pterodactyl/sdk';
import { CopyButton } from '../ui/CopyButton';

type AdminServerResource = ExtensionTableRows['admin.servers'];

/**
 * Admin → Servers: the full UUID, which the built-in row only exposes as the 8-char identifier.
 * The value is selectable as a whole and copies with the same control used across the theme.
 */
function ServerUuidCell({ data }: { data: AdminServerResource }) {
    const { name, uuid } = data.attributes;

    return (
        <div className='plasma-admin-uuid flex items-center gap-1.5 whitespace-nowrap'>
            <code className='select-all font-mono text-mono-sm text-foreground'>{uuid}</code>
            <CopyButton text={uuid} label={`UUID for ${name}`} />
        </div>
    );
}

/**
 * Adds the UUID column to the admin server list. The Panel appends extension columns after the
 * built-in ones (`ServersContainer.tsx`), so it sits after the native row actions.
 */
export function registerAdminColumns(columns: ExtensionSetupContext['columns']): void {
    columns.register('admin.servers', {
        id: 'uuid',
        label: 'UUID',
        component: ServerUuidCell,
    });
}
