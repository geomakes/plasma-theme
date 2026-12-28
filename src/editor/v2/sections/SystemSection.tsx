import {
    ColorSetting,
    EditorCard,
    Segmented,
    SliderSetting,
    TextAreaSetting,
    TextSetting,
    ToggleSetting,
} from '../kit';
import type { SectionProps } from '../types';

/*
 * System & Panel Rules — the Stitch screen: Console, Startup, Files/SFTP and Languages sub-tabs.
 */

type SystemTab = 'console' | 'startup' | 'files' | 'languages';

export default function SystemSection({ provider, theme, onProvider, onTheme, tab: tabValue }: SectionProps) {
    const tab = tabValue as SystemTab;

    return (
        <div className='flex flex-col gap-lg p-lg'>
            {tab === 'console' && (
                <>
                    <EditorCard title='Console Prompt'>
                        <TextSetting
                            fieldKey='console_prompt'
                            label='Console Prompt'
                            value={String(theme.console_prompt ?? '')}
                            maxLength={80}
                            onChange={(value) => onTheme({ console_prompt: value })}
                        />
                        <TextSetting
                            fieldKey='console_prelude'
                            label='Command Prelude'
                            value={String(theme.console_prelude ?? '')}
                            maxLength={200}
                            onChange={(value) => onTheme({ console_prelude: value })}
                        />
                        <ColorSetting
                            fieldKey='console_prelude_color'
                            label='Prelude Color'
                            value={String(theme.console_prelude_color ?? '#fbbf24')}
                            onChange={(value) => onTheme({ console_prelude_color: value })}
                        />
                    </EditorCard>

                    <EditorCard title='Always Ignored Backup Paths'>
                        <TextAreaSetting
                            fieldKey='ignored_backup_paths'
                            label='Always Ignored Backup Paths'
                            value={String(theme.ignored_backup_paths ?? '')}
                            rows={4}
                            placeholder={'node_modules\ncache\nlogs/latest.log'}
                            onChange={(value) => onTheme({ ignored_backup_paths: value })}
                        />
                    </EditorCard>

                    <EditorCard title='Global keybinds'>
                        <ToggleSetting
                            fieldKey='global_keybinds'
                            label='Enable Global Keybinds'
                            help='Ctrl+K search & server power shortcuts'
                            checked={theme.global_keybinds !== false}
                            onChange={(value) => onTheme({ global_keybinds: value })}
                        />
                    </EditorCard>
                </>
            )}

            {tab === 'startup' && (
                <EditorCard title='Startup Permissions' hint='What server owners may edit from the Startup tab.'>
                    <ToggleSetting
                        fieldKey='allow_startup_variables'
                        label='Allow Editing Startup Variables'
                        help='Enabled for all eggs'
                        checked={theme.allow_startup_variables !== false}
                        onChange={(value) => onTheme({ allow_startup_variables: value })}
                    />
                    <ToggleSetting
                        fieldKey='allow_docker_image'
                        label='Allow Changing Docker Image'
                        help='From server Startup tab'
                        checked={theme.allow_docker_image !== false}
                        onChange={(value) => onTheme({ allow_docker_image: value })}
                    />
                </EditorCard>
            )}

            {tab === 'files' && (
                <>
                    <EditorCard title='File Manager'>
                        <Segmented
                            fieldKey='file_manager'
                            label='File Manager'
                            value={String(theme.file_manager ?? 'codemirror')}
                            onChange={(value) => onTheme({ file_manager: value })}
                            options={[
                                { value: 'codemirror', label: 'Default (CodeMirror)' },
                                { value: 'monaco', label: 'Monaco Editor' },
                            ]}
                        />
                    </EditorCard>

                    <EditorCard title='Trash'>
                        <ToggleSetting
                            fieldKey='trash_enabled'
                            label='Enable trash'
                            help='Deleted files go to a trash folder instead of disappearing.'
                            checked={provider.trash_enabled === true}
                            onChange={(value) => onProvider('trash_enabled', value)}
                        />
                        <SliderSetting
                            fieldKey='trash_auto_delete_hours'
                            label='Trash Auto-Delete (hours)'
                            value={Number(provider.trash_auto_delete_hours ?? 72)}
                            min={1}
                            max={720}
                            step={1}
                            unit='h'
                            onChange={(value) => onProvider('trash_auto_delete_hours', String(value))}
                        />
                    </EditorCard>

                    <EditorCard title='SFTP Host Overrides'>
                        <TextAreaSetting
                            fieldKey='sftp_host_overrides'
                            label='SFTP Host Overrides'
                            value={String(theme.sftp_host_overrides ?? '')}
                            rows={4}
                            placeholder={'ndbfr1=fr1.gmhost.es\nndbus1=us1.gmhost.es'}
                            onChange={(value) => onTheme({ sftp_host_overrides: value })}
                        />
                    </EditorCard>
                </>
            )}

            {tab === 'languages' && (
                <EditorCard title='Languages'>
                    <ToggleSetting
                        fieldKey='language_switcher'
                        label='Enable User Language Switcher'
                        help='Show the language selector to signed-in users.'
                        checked={theme.language_switcher === true}
                        onChange={(value) => onTheme({ language_switcher: value })}
                    />
                    <div className='flex flex-col gap-xs'>
                        <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                            Available Languages
                        </span>
                        <div className='flex flex-wrap gap-xs'>
                            {['English (EN)', 'Spanish (ES)'].map((language) => (
                                <span
                                    key={language}
                                    className='rounded-sm border border-light-outline bg-light-surface px-sm py-xs font-label text-label-sm text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface'
                                >
                                    {language}
                                </span>
                            ))}
                        </div>
                    </div>
                </EditorCard>
            )}
        </div>
    );
}
