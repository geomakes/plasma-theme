import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { toast, useNavigationBlocker } from '@pterodactyl/sdk';
import { getRawProviderConfig, setProviderConfig } from '../../core/configStore';
import { resetThemeOverlay } from '../../core/themeOverlay';
import {
    clearThemeImage,
    fetchProviderSettings,
    fetchThemeSettings,
    saveProviderSettings,
    saveThemeSettings,
    uploadThemeImage,
    type ProviderSettingData,
    type ThemeSettingData,
} from '../editorApi';
import {
    DEFAULT_THEME_FORM,
    PALETTE_PRESETS,
    PROVIDER_DEFAULTS,
    SEARCH_INDEX,
    SECRET_MASK,
    fieldElementId,
    searchSettings,
    type SearchKey,
} from '../editorModel';
import { providerPayloadFromForm, themePayloadFromForm } from '../editorState';
import { EXPORT_FILENAME, serializeExport } from '../transfer';
import { useEditorReady } from './editorReady';
import ThemeEditorV2 from './ThemeEditorV2';
import { enter, fieldValue, flip } from './testSupport';
import type { SectionProps } from './types';

const panel = vi.hoisted(() => ({
    search: '' as unknown,
    scheme: 'dark',
    setScheme: vi.fn(),
    navigate: vi.fn(),
    previews: 0,
}));

vi.mock('@pterodactyl/sdk', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk')>()),
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
    useNavigationBlocker: vi.fn(),
    usePanelLocation: () => ({ pathname: '/panel/plasma', search: panel.search }),
    usePanelNavigate: () => panel.navigate,
}));

vi.mock('@pterodactyl/sdk/theme', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pterodactyl/sdk/theme')>()),
    useTheme: () => ({ scheme: panel.scheme, setScheme: panel.setScheme }),
}));

vi.mock('../editorApi', () => ({
    fetchProviderSettings: vi.fn(async () => []),
    fetchThemeSettings: vi.fn(async () => []),
    saveProviderSettings: vi.fn(async () => []),
    saveThemeSettings: vi.fn(async () => []),
    uploadThemeImage: vi.fn(async () => []),
    clearThemeImage: vi.fn(async () => []),
    fetchOAuthProviders: vi.fn(async () => []),
    oauthCallbackUrl: vi.fn((key: string) => `https://panel.example/plasma/oauth/${key}/callback`),
}));

// The settings sections are the real ones, inside a marker: the shell is tested through their fields.
const marked = vi.hoisted(
    () => async (id: string, load: () => Promise<{ readonly default: ComponentType<SectionProps> }>) => {
        const { default: Section } = await load();

        return {
            default: (props: SectionProps) => (
                <div data-testid={`section-${id}`}>
                    <Section {...props} />
                </div>
            ),
        };
    }
);
vi.mock('./sections/BrandingSection', (load) => marked('branding', load));
vi.mock('./sections/LayoutSection', (load) => marked('layout', load));
vi.mock('./sections/IntegrationsSection', (load) => marked('integrations', load));
vi.mock('./sections/SystemSection', (load) => marked('system', load));
vi.mock('./sections/LinksSection', () => ({ default: () => <div data-testid='section-links'>Links controls</div> }));
vi.mock('./sections/AddonsSection', () => ({ default: () => <div data-testid='section-addons'>Addons controls</div> }));
vi.mock('./sections/eggs/EggCatalogueSection', () => ({
    default: () => <div data-testid='section-eggs'>Egg catalogue controls</div>,
}));
vi.mock('./sections/AnnouncementsSection', () => ({
    default: () => <div data-testid='section-announcements'>Announcements controls</div>,
}));
vi.mock('./preview/PreviewPane', async () => {
    const { useState } = await import('react');

    return {
        PreviewPane: ({ page, scheme, viewport }: { page: string; scheme: string; viewport: string }) => {
            const [instance] = useState(() => (panel.previews += 1));

            return (
                <div
                    data-testid='preview'
                    data-page={page}
                    data-scheme={scheme}
                    data-viewport={viewport}
                    data-instance={instance}
                >
                    Preview
                </div>
            );
        },
    };
});

function renderEditor() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });

    return render(
        <QueryClientProvider client={client}>
            <ThemeEditorV2 />
        </QueryClientProvider>
    );
}

/** The editor once its settings have loaded, with `section` open. */
async function openEditor(section = 'branding') {
    panel.search = { section };
    const view = renderEditor();
    await screen.findByTestId(`section-${section}`);

    return view;
}

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: string | RegExp) => fireEvent.click(button(name));
const openTab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const preview = () => ({ ...screen.getByTestId('preview').dataset });
const note = () => document.querySelector('[data-plasma-setting-note]')?.textContent ?? null;
const searchFor = (value: string) =>
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search theme settings' }), { target: { value } });
/** Whether leaving now would ask first, as the editor last told the panel. */
const asksBeforeLeaving = () => vi.mocked(useNavigationBlocker).mock.lastCall?.[0];

/** jsdom has no object URLs. A subclass keeps the stubs off the real URL, which outlives the test. */
const stubObjectUrls = (stubs: Partial<Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>>) =>
    vi.stubGlobal('URL', Object.assign(class extends URL {}, stubs));

const themeSetting = (key: string, value: unknown, type = 'text'): ThemeSettingData => ({
    key,
    type,
    label: key,
    default: null,
    value,
});
const providerSetting = (input: string, value: unknown): ProviderSettingData => ({ input, field: 'text', value });

beforeEach(() => {
    panel.search = '';
    panel.scheme = 'dark';
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    resetThemeOverlay();
    setProviderConfig({});
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
});

describe('Theme Editor v2 shell', () => {
    test('renders the Stitch rail, header and the Branding section by default', async () => {
        const view = renderEditor();

        await waitFor(() => expect(screen.getByTestId('section-branding')).not.toBeNull());
        expect(screen.getByRole('heading', { level: 1, name: 'Branding & Appearance' })).not.toBeNull();
        expect(screen.getByTestId('preview')).not.toBeNull();

        const rail = [...view.container.querySelectorAll<HTMLButtonElement>('[id^="plasma-v2-rail-"]')];
        expect(rail.map((button) => button.getAttribute('aria-label'))).toEqual([
            'Branding & Appearance',
            'Layout & Backgrounds',
            'Navigation & Links',
            'Integrations, OAuth & SEO',
            'Plasma Addons',
            'Egg Catalogue',
            'System & Panel Rules',
            'Announcements',
        ]);
    });

    test('switches sections from the rail and from the preview viewport toggle', async () => {
        renderEditor();
        await waitFor(() => expect(screen.getByTestId('section-branding')).not.toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'Layout & Backgrounds' }));
        await waitFor(() => expect(screen.getByTestId('section-layout')).not.toBeNull());
        expect(screen.getByRole('heading', { level: 1, name: 'Layout & Backgrounds' })).not.toBeNull();
        expect(screen.getByTestId('preview')).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Plasma Addons' }));
        await waitFor(() => expect(screen.getByTestId('section-addons')).not.toBeNull());
        // Addons and the Egg Catalogue are the sections without a preview frame.
        expect(screen.queryByTestId('preview')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Egg Catalogue' }));
        await waitFor(() => expect(screen.getByTestId('section-eggs')).not.toBeNull());
        expect(screen.queryByTestId('preview')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Branding & Appearance' }));
        await waitFor(() => expect(screen.getByTestId('section-branding')).not.toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Tablet' }));
        expect(screen.getByRole('button', { name: 'Tablet' }).getAttribute('aria-pressed')).toBe('true');
    });

    test('the sub-tabs live in the header and the preview follows the active sub-tab; no "Live" pill', async () => {
        renderEditor();
        await waitFor(() => expect(screen.getByTestId('section-branding')).not.toBeNull());
        expect(screen.queryByText('Live')).toBeNull();
        expect(screen.getByRole('tab', { name: 'Colors & Type' })).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Layout & Backgrounds' }));
        await waitFor(() => expect(screen.getByTestId('section-layout')).not.toBeNull());
        expect(screen.getByTestId('preview').getAttribute('data-page')).toBe('dashboard');

        fireEvent.click(screen.getByRole('tab', { name: 'Console' }));
        expect(screen.getByTestId('preview').getAttribute('data-page')).toBe('console');
        expect(screen.getByRole('tab', { name: 'Console' }).getAttribute('aria-selected')).toBe('true');
    });

    test('settings search lists matches and jumps to the section of the result', async () => {
        renderEditor();
        await waitFor(() => expect(screen.getByTestId('section-branding')).not.toBeNull());

        const input = screen.getByRole('searchbox', { name: 'Search theme settings' });
        fireEvent.change(input, { target: { value: 'captcha' } });

        await waitFor(() => expect(screen.getByText('Settings search')).not.toBeNull());
        const result = screen.getAllByRole('button').find((button) => button.textContent?.includes('Captcha'));
        expect(result).toBeDefined();
        fireEvent.click(result!);

        await waitFor(() => expect(screen.getByTestId('section-integrations')).not.toBeNull());
    });

    test('Save starts disabled and the footer exposes reset and import/export', async () => {
        renderEditor();
        await waitFor(() => expect(screen.getByTestId('section-branding')).not.toBeNull());

        const save = screen.getByRole('button', { name: 'Save Changes' });
        expect(save.hasAttribute('disabled')).toBe(true);

        fireEvent.click(screen.getByRole('button', { name: 'Import or export theme JSON' }));
        expect(screen.getByRole('button', { name: 'Export JSON' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Import JSON' })).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Reset changes' })).not.toBeNull();
    });
});

describe('loading the editor', () => {
    test('shows a busy state until both settings lists arrive; export and import do nothing yet', async () => {
        let arrive = (_settings: readonly ThemeSettingData[]) => {};
        vi.mocked(fetchThemeSettings).mockImplementationOnce(() => new Promise((resolve) => (arrive = resolve)));
        const createObjectURL = vi.fn();
        stubObjectUrls({ createObjectURL });
        renderEditor();

        expect(screen.getByLabelText('Loading the theme editor').getAttribute('aria-busy')).toBe('true');
        expect(screen.queryByTestId('preview')).toBeNull();
        press('Import or export theme JSON');
        press('Export JSON');
        await importText('{"border_radius": 4}');
        expect(createObjectURL).not.toHaveBeenCalled();
        expect(toast.success).not.toHaveBeenCalled();

        await act(async () => arrive([themeSetting('border_radius', 20, 'number')]));
        await screen.findByTestId('section-branding');
        expect(screen.queryByLabelText('Loading the theme editor')).toBeNull();
        expect(fieldValue('Border Radius')).toBe('20');
    });

    test.each([
        ['provider', fetchProviderSettings],
        ['theme', fetchThemeSettings],
    ])('a failed %s request shows an error page whose retry loads the editor', async (_name, request) => {
        // Once for the request and once for its automatic retry.
        vi.mocked(request).mockRejectedValueOnce(new Error('Panel offline'));
        vi.mocked(request).mockRejectedValueOnce(new Error('Panel offline'));
        renderEditor();

        await screen.findByText(/Panel offline/);
        expect(screen.queryByRole('heading', { level: 1, name: 'Branding & Appearance' })).toBeNull();
        press(/try again|retry/i);
        await screen.findByTestId('section-branding');
        expect(screen.queryByText(/Panel offline/)).toBeNull();
    });

    test('tells the opening animation when there is an editor, or its error page, to reveal', async () => {
        const ready = renderHook(() => useEditorReady()).result;
        renderEditor();
        expect(ready.current).toBe(false);
        await screen.findByTestId('section-branding');
        await waitFor(() => expect(ready.current).toBe(true));

        cleanup();
        const again = renderHook(() => useEditorReady()).result;
        expect(again.current).toBe(false);
        // Once for the request and once for its automatic retry.
        vi.mocked(fetchThemeSettings).mockRejectedValueOnce(new Error('Panel offline'));
        vi.mocked(fetchThemeSettings).mockRejectedValueOnce(new Error('Panel offline'));
        renderEditor();
        await screen.findByText(/Panel offline/);
        await waitFor(() => expect(again.current).toBe(true));
    });
});

describe('moving between sections', () => {
    test('opens the section of the address with its first sub-tab', async () => {
        await openEditor('system');

        expect(screen.getByRole('heading', { level: 1, name: 'System & Panel Rules' })).not.toBeNull();
        expect(button('System & Panel Rules').getAttribute('aria-current')).toBe('page');
        expect(screen.getByRole('tab', { name: 'Console' }).getAttribute('aria-selected')).toBe('true');
        expect(preview().page).toBe('console');
    });

    test('a section without sub-tabs has no tab list and opens the preview on its page', async () => {
        await openEditor('announcements');

        expect(screen.queryByRole('tablist')).toBeNull();
        expect(preview().page).toBe('console');
        press('Navigation & Links');
        expect(screen.getByTestId('section-links')).not.toBeNull();
        expect(preview().page).toBe('server');
    });

    test.each([[null], [{}], [{ section: 'nope' }], [{ section: 3 }]])(
        'the address %j opens Branding',
        async (search) => {
            panel.search = search;
            renderEditor();

            expect(await screen.findByTestId('section-branding')).not.toBeNull();
        }
    );

    test('keeps the section in the address and leaves the rest of it alone', async () => {
        window.history.replaceState(null, '', '/panel/plasma?debug=1#top');
        await openEditor();

        press('Layout & Backgrounds');
        expect(window.location.href).toMatch(/\/panel\/plasma\?debug=1&section=layout#top$/);
        press('Branding & Appearance');
        expect(window.location.href).toMatch(/\/panel\/plasma\?debug=1#top$/);
    });

    test('still opens the section when the browser refuses to change the address', async () => {
        await openEditor();
        vi.spyOn(window.history, 'replaceState').mockImplementation(() => {
            throw new DOMException('Too many calls', 'SecurityError');
        });

        press('Layout & Backgrounds');
        expect(screen.getByTestId('section-layout')).not.toBeNull();
    });

    test.each([
        ['ArrowDown', 'branding', 'Layout & Backgrounds'],
        ['ArrowRight', 'layout', 'Navigation & Links'],
        ['ArrowDown', 'announcements', 'Branding & Appearance'],
        ['ArrowUp', 'layout', 'Branding & Appearance'],
        ['ArrowLeft', 'branding', 'Announcements'],
        ['Home', 'system', 'Branding & Appearance'],
        ['End', 'layout', 'Announcements'],
    ])('%s on the rail at %s opens and focuses "%s"', async (key, from, to) => {
        const view = await openEditor(from);
        const current = view.container.querySelector('[aria-current="page"]') as HTMLElement;

        // fireEvent returns false when the page scroll was prevented.
        expect(fireEvent.keyDown(current, { key })).toBe(false);
        expect(button(to).getAttribute('aria-current')).toBe('page');
        await waitFor(() => expect(document.activeElement).toBe(button(to)));
    });

    test('other keys on the rail keep their normal behaviour', async () => {
        await openEditor();

        expect(fireEvent.keyDown(button('Branding & Appearance'), { key: 'a' })).toBe(true);
        expect(button('Branding & Appearance').getAttribute('aria-current')).toBe('page');
    });

    test.each([
        ['dark', 'light'],
        ['light', 'dark'],
    ])('the scheme button turns %s into %s, and Back returns to the extensions', async (from, to) => {
        panel.scheme = from;
        await openEditor();
        expect(preview().scheme).toBe(from);

        press('Toggle color scheme');
        expect(panel.setScheme).toHaveBeenCalledExactlyOnceWith(to);
        press('Back to Admin');
        expect(panel.navigate).toHaveBeenCalledExactlyOnceWith({ to: '/panel/extensions' });
    });
});

describe('the preview toolbar', () => {
    test('changes the size, the page and the scheme, and Refresh loads the preview again', async () => {
        await openEditor();
        const first = preview();
        expect(first).toMatchObject({ page: 'dashboard', scheme: 'dark', viewport: 'desktop' });

        press('Mobile');
        expect(preview().viewport).toBe('mobile');
        enter('Preview page', 'files');
        expect(preview().page).toBe('files');
        press('Dark preview');
        expect(preview().scheme).toBe('light');
        press('Light preview');
        expect(preview().scheme).toBe('dark');
        expect(preview().instance).toBe(first.instance);
        press('Refresh');
        expect(preview()).toMatchObject({ page: 'files', scheme: 'dark', viewport: 'mobile' });
        expect(preview().instance).not.toBe(first.instance);
    });

    test('a changed setting opens the page and scheme that show it', async () => {
        await openEditor();

        enter('Border Radius', '4');
        expect(preview().page).toBe('dashboard');
        openTab('Light');
        expect(preview().scheme).toBe('light');
        enter('Primary colour', '#123456');
        openTab('Dark');
        expect(preview().scheme).toBe('dark');
        press('Layout & Backgrounds');
        enter('Login page layout', 'minimal');
        expect(preview().page).toBe('login');
    });

    test('a page that depends on the chosen value follows it', async () => {
        await openEditor('integrations');
        openTab('Billing & Bot');

        openTab('Server card');
        expect(preview().page).toBe('dashboard');
        expect(note()).toContain('Shows once the player count is on.');
        flip('Show player count');
        expect(preview().page).toBe('server');
        expect(note()).toBeNull();
    });

    test('a setting no page can show is explained beside the preview until another tab opens', async () => {
        await openEditor('system');

        enter('Always Ignored Backup Paths', 'tmp');
        expect(note()).toBe('New backups skip: tmp');
        openTab('Startup');
        expect(note()).toBeNull();
    });

    test('a preset changes the whole palette without leaving the page on screen', async () => {
        await openEditor();
        enter('Preview page', 'account');

        press('Dracula');
        expect(fieldValue('Primary hex')).toBe(PALETTE_PRESETS.find(({ id }) => id === 'dracula')?.dark[0]);
        expect(preview()).toMatchObject({ page: 'account', scheme: 'dark' });
    });
});

describe('the draft', () => {
    test('shows on the page while editing and leaves with the editor', async () => {
        setProviderConfig({ site_name: 'Stored' });
        vi.mocked(fetchProviderSettings).mockResolvedValueOnce([providerSetting('site_name', 'Stored')]);
        const view = await openEditor();
        const radius = () => document.documentElement.style.getPropertyValue('--radius');
        const before = radius();

        enter('Border Radius', '3');
        expect(radius()).not.toBe(before);
        openTab('Site Identity');
        enter('Site Name', 'Draft');
        expect(getRawProviderConfig().site_name).toBe('Draft');

        view.unmount();
        expect(radius()).toBe('');
        expect(getRawProviderConfig()).toEqual({ site_name: 'Stored' });
    });

    test('asks before leaving only while something is unsaved', async () => {
        await openEditor();
        expect(asksBeforeLeaving()).toBe(false);

        enter('Border Radius', '3');
        expect(asksBeforeLeaving()).toBe(true);
        const confirm = vi.fn(() => false);
        vi.stubGlobal('confirm', confirm);
        const leave = { pathname: '/', params: {}, search: {} };
        const options = vi.mocked(useNavigationBlocker).mock.lastCall?.[1];
        expect(options?.confirm?.({ current: leave, next: leave, action: 'PUSH' })).toBe(false);
        expect(confirm).toHaveBeenCalledExactlyOnceWith(
            'You have unsaved changes. Leave the Theme Editor and discard them?'
        );

        enter('Border Radius', '12');
        expect(asksBeforeLeaving()).toBe(false);
        expect(button('Save Changes').disabled).toBe(true);
    });

    test('Reset asks first, then restores the saved values and forgets typed secrets', async () => {
        await openEditor('integrations');
        openTab('Billing & Bot');
        expect(button('Reset changes').disabled).toBe(true);
        enter('Billing URL', 'https://pay.example.com');
        enter('API key', 'secret');

        press('Reset changes');
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
        expect(fieldValue('Billing URL')).toBe('https://pay.example.com');

        press('Reset changes');
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Discard changes' }));
        expect(fieldValue('Billing URL')).toBe('');
        expect(fieldValue('API key')).toBe('');
        expect(asksBeforeLeaving()).toBe(false);
        expect(saveProviderSettings).not.toHaveBeenCalled();
    });
});

describe('saving', () => {
    test('sends both forms with the typed secrets, then shows what the panel stored', async () => {
        vi.mocked(saveProviderSettings).mockResolvedValueOnce([
            providerSetting('billing_url', 'https://pay.example.com/'),
            providerSetting('billing_api_key', SECRET_MASK),
        ]);
        vi.mocked(saveThemeSettings).mockResolvedValueOnce([themeSetting('seo_meta_title', 'Hosting')]);
        await openEditor('integrations');
        openTab('SEO & Meta');
        enter('Meta Title', ' Hosting ');
        openTab('Billing & Bot');
        enter('Billing URL', 'https://pay.example.com');
        enter('API key', ' secret ');

        press('Save Changes');
        await waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith('Changes saved.'));
        expect(saveProviderSettings).toHaveBeenCalledExactlyOnceWith({
            ...providerPayloadFromForm({ ...PROVIDER_DEFAULTS, billing_url: 'https://pay.example.com' }),
            billing_api_key: 'secret',
        });
        expect(saveThemeSettings).toHaveBeenCalledExactlyOnceWith(
            themePayloadFromForm({ ...DEFAULT_THEME_FORM, seo_meta_title: 'Hosting' })
        );

        expect(fieldValue('Billing URL')).toBe('https://pay.example.com/');
        expect(screen.getByLabelText<HTMLInputElement>(/^API key/).value).toBe('');
        expect(screen.getByLabelText<HTMLInputElement>(/^API key/).placeholder).toContain('stored');
        expect(button('Save Changes').disabled).toBe(true);
        expect(asksBeforeLeaving()).toBe(false);
        cleanup();
        expect(getRawProviderConfig().billing_url).toBe('https://pay.example.com/');
        expect(JSON.stringify(getRawProviderConfig())).not.toContain('secret');
    });

    test('a typed secret alone is a change worth saving', async () => {
        await openEditor('integrations');
        openTab('Billing & Bot');
        enter('API secret', '   ');
        expect(button('Save Changes').disabled).toBe(true);
        enter('API secret', 's');
        expect(button('Save Changes').disabled).toBe(false);
    });

    test('a refused save keeps the draft and says why until dismissed or saved again', async () => {
        vi.mocked(saveThemeSettings).mockRejectedValueOnce(new Error('Radius refused'));
        await openEditor();
        enter('Border Radius', '3');

        press('Save Changes');
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toContain('Could not save.');
        expect(alert.textContent).toContain('Radius refused');
        expect(toast.error).toHaveBeenCalledOnce();
        expect(toast.success).not.toHaveBeenCalled();
        expect(fieldValue('Border Radius')).toBe('3');
        expect(button('Save Changes').disabled).toBe(false);

        press('Dismiss error');
        expect(screen.queryByRole('alert')).toBeNull();
    });

    test('what is typed while a save runs is not overwritten by its answer', async () => {
        let finish = (_settings: readonly ThemeSettingData[]) => {};
        vi.mocked(saveThemeSettings).mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
        await openEditor('integrations');
        openTab('Billing & Bot');
        enter('Alert title', 'First');

        press('Save Changes');
        expect(button('Saving…').disabled).toBe(true);
        expect(button('Reset changes').disabled).toBe(true);
        enter('Alert title', 'Second');
        enter('API key', 'typed later');
        await act(async () => finish([]));
        await waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith('Changes saved.'));

        expect(fieldValue('Alert title')).toBe('Second');
        expect(fieldValue('API key')).toBe('typed later');
        expect(button('Save Changes').disabled).toBe(false);
    });
});

describe('theme images', () => {
    const file = new File(['x'], 'logo.png', { type: 'image/png' });
    const upload = () => fireEvent.change(screen.getByLabelText('Dark Mode Logo'), { target: { files: [file] } });
    const image = () => screen.getByTestId('section-branding').querySelector('img')?.getAttribute('src');

    test('an upload is stored at once, shown in the form and not counted as unsaved', async () => {
        vi.mocked(uploadThemeImage).mockResolvedValueOnce([
            themeSetting('logo_dark', 'https://cdn.example/logo.png', 'image'),
        ]);
        panel.scheme = 'light';
        await openEditor();
        openTab('Site Identity');

        upload();
        await waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith('Dark mode logo updated.'));
        expect(uploadThemeImage).toHaveBeenCalledExactlyOnceWith('logo_dark', file);
        expect(image()).toBe('https://cdn.example/logo.png');
        expect(preview().scheme).toBe('dark');
        expect(asksBeforeLeaving()).toBe(false);
    });

    test('removing an image clears it', async () => {
        vi.mocked(fetchThemeSettings).mockResolvedValueOnce([
            themeSetting('logo_dark', 'https://cdn.example/logo.png', 'image'),
        ]);
        vi.mocked(clearThemeImage).mockResolvedValueOnce([themeSetting('logo_dark', '', 'image')]);
        await openEditor();
        openTab('Site Identity');
        expect(image()).toBe('https://cdn.example/logo.png');

        press('Remove');
        await waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith('Dark mode logo removed.'));
        expect(clearThemeImage).toHaveBeenCalledExactlyOnceWith('logo_dark');
        expect(image()).toBeUndefined();
        expect(asksBeforeLeaving()).toBe(false);
    });

    test('a refused upload says why and changes nothing', async () => {
        vi.mocked(uploadThemeImage).mockRejectedValueOnce(new Error('Too large'));
        await openEditor();
        openTab('Site Identity');

        upload();
        await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
        expect(vi.mocked(toast.error).mock.lastCall?.[0]).toContain('Too large');
        expect(toast.success).not.toHaveBeenCalled();
        expect(image()).toBeUndefined();
    });
});

/** Chooses a settings file whose content the browser reads as `text`. */
async function importText(text: string): Promise<void> {
    await importFile(Object.assign(new File([text], EXPORT_FILENAME), { text: async () => text }));
}

async function importFile(file: File): Promise<void> {
    await act(async () => {
        fireEvent.change(screen.getByLabelText('Import settings JSON file'), { target: { files: [file] } });
    });
}

describe('import and export', () => {
    test('exports the draft, without secrets, as a download', async () => {
        const blobs: Blob[] = [];
        const revokeObjectURL = vi.fn();
        const createObjectURL = (blob: Blob) => `blob:settings-${blobs.push(blob)}`;
        stubObjectUrls({ createObjectURL, revokeObjectURL });
        const downloads: string[] = [];
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
            downloads.push(`${this.download} ${this.href}`);
        });
        await openEditor('integrations');
        openTab('Billing & Bot');
        enter('API key', 'top-secret');
        enter('Alert title', 'Low memory');

        press('Import or export theme JSON');
        press('Export JSON');
        expect(downloads).toEqual([`${EXPORT_FILENAME} blob:settings-1`]);
        const text = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsText(blobs[0] as Blob);
        });
        const provider = { ...PROVIDER_DEFAULTS, ram_upgrade_title: 'Low memory' };
        expect(text).toBe(serializeExport({ provider, theme: DEFAULT_THEME_FORM }));
        expect(text).not.toContain('top-secret');
        expect(toast.success).toHaveBeenCalledWith('Settings exported. Secrets are not included.');
        expect(screen.queryByRole('button', { name: 'Export JSON' })).toBeNull();
        expect(document.querySelector('a[download]')).toBeNull();
        await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:settings-1'));
    });

    test('a failed export says so and keeps the menu open', async () => {
        const createObjectURL = () => {
            throw new Error('No memory');
        };
        stubObjectUrls({ createObjectURL });
        await openEditor();
        press('Import or export theme JSON');
        press('Export JSON');

        expect(vi.mocked(toast.error).mock.lastCall?.[0]).toMatch(/^Export failed\. .*No memory/);
        expect(button('Export JSON')).not.toBeNull();
    });

    test('Import JSON opens the file picker', async () => {
        await openEditor();
        const opened = vi.spyOn(screen.getByLabelText<HTMLInputElement>('Import settings JSON file'), 'click');

        press('Import or export theme JSON');
        press('Import JSON');
        expect(opened).toHaveBeenCalledOnce();
    });

    test('merges a settings file into the draft for review and saves nothing', async () => {
        await openEditor();
        enter('Primary hex', '#123456');

        await importText('{"border_radius": 4, "site_name": "Imported"}');
        expect(fieldValue('Border Radius')).toBe('4');
        expect(fieldValue('Primary hex')).toBe('#123456');
        openTab('Site Identity');
        expect(fieldValue('Site Name')).toBe('Imported');
        expect(toast.success).toHaveBeenCalledExactlyOnceWith('Imported 2 settings. Review the form, then save.');
        expect(button('Save Changes').disabled).toBe(false);
        expect(saveThemeSettings).not.toHaveBeenCalled();
    });

    test('a refused file shows its problem until a good one is imported', async () => {
        await openEditor();

        await importText('{"captcha_secret_key": "x"}');
        const alert = screen.getByRole('alert');
        expect(alert.textContent).toContain('Import failed.');
        expect(vi.mocked(toast.error).mock.lastCall?.[0]).toMatch(/^Import failed\. ./);
        expect(asksBeforeLeaving()).toBe(false);

        await importText('{"border_radius": 4}');
        expect(screen.queryByRole('alert')).toBeNull();
        expect(toast.success).toHaveBeenCalledExactlyOnceWith('Imported 1 setting. Review the form, then save.');
    });

    test('a browser without File.text() reads the file through FileReader', async () => {
        await openEditor();
        const file = Object.assign(new File(['{"border_radius": 7}'], EXPORT_FILENAME), { text: undefined });

        await importFile(file as unknown as File);
        await waitFor(() => expect(fieldValue('Border Radius')).toBe('7'));
    });

    test('an unreadable file is reported and import stays available', async () => {
        await openEditor();
        const read = () => Promise.reject(new DOMException('Gone', 'NotFoundError'));

        await importFile(Object.assign(new File([''], EXPORT_FILENAME), { text: read }));
        expect(screen.getByRole('alert').textContent).toContain('Could not read that file.');
        expect(toast.error).toHaveBeenCalledExactlyOnceWith('Import failed. Could not read that file.');
        press('Import or export theme JSON');
        expect(button('Import JSON').disabled).toBe(false);
    });

    test('an unreadable file is reported through FileReader too', async () => {
        await openEditor();
        vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(function (this: FileReader) {
            this.onerror?.(new ProgressEvent('error') as ProgressEvent<FileReader>);
        });
        const file = Object.assign(new File([''], EXPORT_FILENAME), { text: undefined });

        await importFile(file as unknown as File);
        expect(screen.getByRole('alert').textContent).toContain('Could not read that file.');
    });

    test('a cancelled picker changes nothing', async () => {
        await openEditor();
        fireEvent.change(screen.getByLabelText('Import settings JSON file'), { target: { files: [] } });

        expect(toast.success).not.toHaveBeenCalled();
        expect(toast.error).not.toHaveBeenCalled();
        expect(asksBeforeLeaving()).toBe(false);
    });
});

describe('settings search', () => {
    test('counts the matches, says when there is none and clears', async () => {
        await openEditor();

        searchFor('zzz');
        expect(screen.getByText(/^No settings match “zzz”/)).not.toBeNull();
        expect(screen.queryByRole('list', { name: 'Settings matching the search' })).toBeNull();
        searchFor('font_family');
        expect(screen.getByText(/^1 setting match “font_family”/)).not.toBeNull();
        searchFor('captcha');
        expect(screen.getByText(new RegExp(`^${searchSettings('captcha').length} settings match`))).not.toBeNull();

        press('Clear search');
        expect(screen.getByTestId('section-branding')).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    });

    // The colours sit in a palette whose scheme the search cannot choose.
    const fields = [...new Set(SEARCH_INDEX.map(({ key }) => key))].filter((key) => !/^(dark|light)_/.test(key));

    function jumpTo(key: SearchKey): void {
        searchFor(key);
        const results = within(screen.getByRole('list', { name: 'Settings matching the search' }));
        const position = searchSettings(key).findIndex((result) => result.key === key);
        fireEvent.click(results.getAllByRole('button')[position] as HTMLElement);
    }

    test.each(fields)('choosing %s opens the tab that holds it and focuses its field', async (key) => {
        await openEditor();

        jumpTo(key);
        expect(document.getElementById(fieldElementId(key))?.contains(document.activeElement)).toBe(true);
    });

    test.each(['dark_primary', 'light_primary'] as const)('choosing %s opens the palette', async (key) => {
        await openEditor('layout');

        jumpTo(key);
        expect(screen.getByText('Panel Color Palette')).not.toBeNull();
        expect(window.location.search).toBe('');
    });

    test('a jump keeps the address and the preview with the section it opens', async () => {
        await openEditor();

        jumpTo('trash_enabled');
        expect(window.location.search).toBe('?section=system');
        expect(screen.getByRole('tab', { name: 'Files/SFTP' }).getAttribute('aria-selected')).toBe('true');
        expect(preview().page).toBe('files');
    });
});
