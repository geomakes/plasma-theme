import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { EMPTY_THEME, enter, fieldValue, flip, isOn, sectionProps } from '../testSupport';
import SystemSection from './SystemSection';

afterEach(() => cleanup());

describe('System & Panel Rules: Console', () => {
    test('edits the prompt, the prelude, the ignored paths and the keybinds', () => {
        const props = sectionProps({ tab: 'console' });
        render(<SystemSection {...props} />);

        expect(fieldValue('Console Prompt')).toBe('plasma@console~');
        enter('Console Prompt', 'root#');
        expect(props.onTheme).toHaveBeenLastCalledWith({ console_prompt: 'root#' });
        enter('Command Prelude', 'say hi');
        expect(props.onTheme).toHaveBeenLastCalledWith({ console_prelude: 'say hi' });
        enter('Prelude Color colour picker', '#00ff00');
        expect(props.onTheme).toHaveBeenLastCalledWith({ console_prelude_color: '#00ff00' });
        enter('Always Ignored Backup Paths', 'tmp');
        expect(props.onTheme).toHaveBeenLastCalledWith({ ignored_backup_paths: 'tmp' });
        flip('Enable Global Keybinds');
        expect(props.onTheme).toHaveBeenLastCalledWith({ global_keybinds: false });
    });

    test('settings without a value show empty fields and the default colour', () => {
        render(<SystemSection {...sectionProps({ tab: 'console', theme: EMPTY_THEME })} />);

        expect(fieldValue('Console Prompt')).toBe('');
        expect(fieldValue('Command Prelude')).toBe('');
        expect(fieldValue('Prelude Color colour picker')).toBe('#fbbf24');
        expect(fieldValue('Always Ignored Backup Paths')).toBe('');
    });
});

describe('System & Panel Rules: Startup', () => {
    test('turns the two startup permissions on and off', () => {
        const props = sectionProps({ tab: 'startup', theme: { allow_docker_image: false } });
        render(<SystemSection {...props} />);

        expect(isOn('Allow Editing Startup Variables')).toBe(true);
        expect(isOn('Allow Changing Docker Image')).toBe(false);
        flip('Allow Editing Startup Variables');
        expect(props.onTheme).toHaveBeenLastCalledWith({ allow_startup_variables: false });
        flip('Allow Changing Docker Image');
        expect(props.onTheme).toHaveBeenLastCalledWith({ allow_docker_image: true });
    });
});

describe('System & Panel Rules: Files/SFTP', () => {
    test('chooses the editor and edits the trash and the SFTP hosts', () => {
        const props = sectionProps({ tab: 'files', provider: { trash_enabled: false } });
        render(<SystemSection {...props} />);

        expect(screen.getByRole('tab', { name: 'Default (CodeMirror)' }).getAttribute('aria-selected')).toBe('true');
        fireEvent.click(screen.getByRole('tab', { name: 'Monaco Editor' }));
        expect(props.onTheme).toHaveBeenLastCalledWith({ file_manager: 'monaco' });
        flip('Enable trash');
        expect(props.onProvider).toHaveBeenLastCalledWith('trash_enabled', true);
        expect(screen.getByText('168h')).not.toBeNull();
        enter('Trash Auto-Delete (hours)', '24');
        expect(props.onProvider).toHaveBeenLastCalledWith('trash_auto_delete_hours', '24');
        enter('SFTP Host Overrides', 'node=sftp.example.com');
        expect(props.onTheme).toHaveBeenLastCalledWith({ sftp_host_overrides: 'node=sftp.example.com' });
    });

    test('the retention cannot go below the one hour the panel accepts', () => {
        const props = sectionProps({ tab: 'files' });
        render(<SystemSection {...props} />);

        enter('Trash Auto-Delete (hours)', '0');
        expect(props.onProvider).toHaveBeenLastCalledWith('trash_auto_delete_hours', '1');
    });

    test('settings without a value use CodeMirror and no host overrides', () => {
        render(<SystemSection {...sectionProps({ tab: 'files', theme: EMPTY_THEME })} />);

        expect(screen.getByRole('tab', { name: 'Default (CodeMirror)' }).getAttribute('aria-selected')).toBe('true');
        expect(fieldValue('SFTP Host Overrides')).toBe('');
    });
});

describe('System & Panel Rules: Languages', () => {
    test('switches the language selector and lists the two languages', () => {
        const props = sectionProps({ tab: 'languages' });
        render(<SystemSection {...props} />);

        expect(isOn('Enable User Language Switcher')).toBe(false);
        flip('Enable User Language Switcher');
        expect(props.onTheme).toHaveBeenLastCalledWith({ language_switcher: true });
        expect(screen.getByText('English (EN)')).not.toBeNull();
        expect(screen.getByText('Spanish (ES)')).not.toBeNull();
        expect(screen.queryByLabelText('Console Prompt')).toBeNull();
    });
});
