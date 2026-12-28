import { useSkin, type PrimitiveProps } from '@pterodactyl/sdk/theme';
import { useCopyrightText } from '../core/configStore';
import { cn } from '../ui/cn';

/**
 * Replaces the `PageFooter` primitive: the administrator's footer text, or nothing when it is empty or
 * not delivered (signed-out visitors do not receive `copyright_text`). Keeps the primitive's
 * `data-ui`/`data-part` attributes and recipes through `useSkin`.
 */
export function PageFooter({ className }: PrimitiveProps<'PageFooter'>) {
    const ui = useSkin('PageFooter', {});
    const copyrightText = useCopyrightText();

    if (copyrightText === null) return null;

    return (
        <div {...ui('root', cn('plasma-footer-wrap', className))}>
            <p {...ui('text', 'plasma-footer-text')}>{copyrightText}</p>
        </div>
    );
}
