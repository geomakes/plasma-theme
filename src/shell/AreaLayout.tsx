import type { ReactNode } from 'react';
import { Main } from '@pterodactyl/sdk/theme';

/**
 * The thin layout of the account and admin areas: `layout.app` draws their navigation and slots, so
 * these only place the page in `<Main>`. Eager-safe (imports only `@pterodactyl/sdk/theme`).
 */
export function AreaLayout({ className, children }: { readonly className?: string; readonly children?: ReactNode }) {
    return <Main {...(className === undefined ? {} : { className })}>{children}</Main>;
}
