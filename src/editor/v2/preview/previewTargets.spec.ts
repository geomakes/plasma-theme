import { describe, expect, test } from 'vitest';
import { DEFAULT_THEME_FORM, PROVIDER_DEFAULTS } from '../../editorModel';
import type { SectionId } from '../types';
import { initialPreviewPage, previewNote, previewTarget } from './previewTargets';

describe('previewTarget', () => {
    test('a colour only chooses the scheme it belongs to', () => {
        expect(previewTarget('dark_primary')).toEqual({ scheme: 'dark' });
        expect(previewTarget('light_background_secondary')).toEqual({ scheme: 'light' });
    });

    test('a setting nobody placed changes nothing in the preview', () => {
        expect(previewTarget('not_a_setting')).toEqual({});
        expect(previewNote('not_a_setting', {})).toBeNull();
    });
});

describe('initialPreviewPage', () => {
    test.each([
        ['announcements', '', 'console'],
        ['links', '', 'server'],
        ['layout', 'console', 'console'],
        ['layout', 'cards', 'dashboard'],
        ['integrations', 'oauth', 'login'],
        ['integrations', 'billing', 'server'],
        ['integrations', 'seo', 'search'],
        ['system', 'console', 'console'],
        ['system', 'startup', 'startup'],
        ['system', 'files', 'files'],
        ['branding', '', 'dashboard'],
    ] as const)('%s/%s opens the %s page', (section, tab, page) => {
        expect(initialPreviewPage(section satisfies SectionId, tab)).toBe(page);
    });
});

describe('previewNote', () => {
    test.each([
        ['favicon', null, 'Browser tab icon: the Plasma logo.'],
        ['favicon', '/files/icon.png', 'Browser tab icon: your image.'],
        ['ignored_backup_paths', ' ', 'New backups include every file.'],
        ['ignored_backup_paths', 'logs/\n\n  cache/ ', 'New backups skip: logs/, cache/'],
        ['global_keybinds', true, 'Ctrl/⌘ + K opens the server search on every page.'],
        ['global_keybinds', false, 'Ctrl/⌘ + K does nothing.'],
        ['allow_startup_command', true, 'The panel keeps the startup command read-only.'],
        ['file_manager', 'monaco', 'Files open in Monaco, the VS Code editor.'],
        ['file_manager', 'codemirror', 'Files open in CodeMirror, the panel editor.'],
        ['billing_platform', 'paymenter', 'Plans are read from Paymenter.'],
        ['billing_platform', 'whmcs', 'Plans are read from WHMCS.'],
        ['trash_auto_delete_hours', '24', 'Deleted files stay in the trash for 24 hours.'],
    ])('%s = %j is told in words', (key, value, note) => {
        expect(previewNote(key, { [key]: value })).toBe(note);
    });

    test.each([
        ['stat_card', { stat_tiles: false }, { stat_tiles: true }, 'Shows once the stat row is on.'],
        [
            'auth_overlay_darkness',
            { auth_background_image: null },
            { auth_background_image: '/a.png' },
            'Shows once there is an auth background image.',
        ],
        [
            'console_prelude_color',
            { console_prelude: '  ' },
            { console_prelude: 'Hi' },
            'Shows once the console prelude has text.',
        ],
        [
            'captcha_site_key',
            { captcha_provider: 'none' },
            { captcha_provider: 'hcaptcha' },
            'Shows once a captcha provider is chosen.',
        ],
        [
            'side_console_label',
            { side_console_enabled: false },
            { side_console_enabled: true },
            'Shows once the side console is on.',
        ],
        [
            'login_panel_gradient_start',
            { login_panel_bg_type: 'gradient', login_page: 'centered' },
            { login_panel_bg_type: 'gradient', login_page: 'split_card' },
            'Shows when the login page is split and its panel background is Gradient.',
        ],
    ])('%s says what it waits for until it is met', (key, unmet, met, note) => {
        const values = { ...DEFAULT_THEME_FORM, ...PROVIDER_DEFAULTS };

        expect(previewNote(key, { ...values, ...unmet })).toBe(note);
        expect(previewNote(key, { ...values, ...met })).toBeNull();
    });
});
