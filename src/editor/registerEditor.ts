import type { ExtensionSetupContext } from '@pterodactyl/sdk';

type EditorScreens = ExtensionSetupContext['screens'];

/**
 * Registers the `theme-editor` screen declared in extension.json. Call it from `defineTheme`'s
 * `setup({ screens })`; the dynamic import keeps the editor in its own chunk.
 *
 *   import { registerEditor } from './editor/registerEditor';
 *   setup({ config, screens }) { ...; registerEditor(screens); }
 */
export function registerEditor(screens: EditorScreens): void {
    screens.register('theme-editor', () => import('./v2/ThemeEditorV2'));
}
