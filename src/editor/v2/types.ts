import type { PreviewPage } from './preview/previewTargets';
import type { SecretForm, SettingsTabProps } from '../editorState';

export type SectionId =
    | 'branding'
    | 'layout'
    | 'links'
    | 'integrations'
    | 'addons'
    | 'eggs'
    | 'system'
    | 'announcements';

export type Viewport = 'desktop' | 'tablet' | 'mobile';

/** Everything a Theme Editor section receives from the shell. */
export interface SectionProps extends SettingsTabProps {
    readonly search: string;
    /** Active sub-tab of the section (owned by the shell so the preview follows it). */
    readonly tab: string;
    readonly onTab: (tab: string) => void;
    /** Opens the live preview on a page or scheme, for a choice that is not a setting. */
    readonly onPreview: (target: { readonly page?: PreviewPage; readonly scheme?: 'dark' | 'light' }) => void;
}

export type { SecretForm };
