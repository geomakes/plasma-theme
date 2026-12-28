import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    ArrowLeft,
    ArrowUpDown,
    Download,
    Egg,
    Info,
    LayoutDashboard,
    ListTree,
    Megaphone,
    Monitor,
    Moon,
    Package,
    Palette,
    RefreshCw,
    RotateCcw,
    Save,
    Search,
    Share2,
    SlidersHorizontal,
    Smartphone,
    Sun,
    Tablet,
    Upload,
    X,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { toast, useNavigationBlocker, usePanelLocation, usePanelNavigate } from '@pterodactyl/sdk';
import { useTheme } from '@pterodactyl/sdk/theme';
import { describeApiError } from '../../core/api/request';
import { setProviderConfigPreview } from '../../core/configStore';
import { publishSavedChange } from '../../core/liveSettings';
import { setThemeSettingsPreview } from '../../core/themeOverlay';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { ErrorState } from '../../ui/ErrorState';
import { uploadAnyThemeImage } from '../themeImageUpload';
import { PlasmaMark } from '../../ui/PlasmaMark';
import { useBrandLogo } from '../../core/brandLogo';
import { Skeleton } from '../../ui/Skeleton';
import {
    clearThemeImage,
    fetchProviderSettings,
    fetchThemeSettings,
    saveProviderSettings,
    saveThemeSettings,
    type ProviderPayload,
} from '../editorApi';
import {
    SECRET_KEYS,
    THEME_COPY,
    fieldElementId,
    searchSettings,
    type ProviderFieldKey,
    type SearchResult,
    type SecretKey,
    type ThemeForm,
    type ThemeImageKey,
} from '../editorModel';
import {
    emptySecretForm,
    providerFormFromSettings,
    providerPayloadFromForm,
    sameSnapshot,
    secretConfiguredFromSettings,
    secretPayloadFromForm,
    themeFormFromSettings,
    themePayloadFromForm,
    type EditorSnapshot,
} from '../editorState';
import { EXPORT_FILENAME, IMPORT_HINT, parseImport, serializeExport } from '../transfer';
import AddonsSection from './sections/AddonsSection';
import AnnouncementsSection from './sections/AnnouncementsSection';
import EggCatalogueSection from './sections/eggs/EggCatalogueSection';
import BrandingSection from './sections/BrandingSection';
import IntegrationsSection from './sections/IntegrationsSection';
import LayoutSection from './sections/LayoutSection';
import LinksSection from './sections/LinksSection';
import SystemSection from './sections/SystemSection';
import { useAnnounceEditor } from './editorReady';
import { PreviewPane } from './preview/PreviewPane';
import {
    PREVIEW_PAGES,
    initialPreviewPage,
    previewNote,
    previewTarget,
    type PreviewPage,
} from './preview/previewTargets';
import type { SectionId, SectionProps, Viewport } from './types';

const PROVIDER_QUERY_KEY = ['plasma-editor', 'provider-settings'] as const;
const THEME_QUERY_KEY = ['plasma-editor', 'theme-settings'] as const;

const UNSAVED_MESSAGE = 'You have unsaved changes. Leave the Theme Editor and discard them?';

export interface EditorSection {
    readonly id: SectionId;
    readonly label: string;
    readonly title: string;
    readonly subtitle: string;
    readonly icon: LucideIcon;
    readonly preview: boolean;
    readonly tabs?: readonly { readonly id: string; readonly label: string }[];
}

export const EDITOR_SECTIONS: readonly EditorSection[] = [
    {
        id: 'branding',
        label: 'Branding & Appearance',
        title: 'Branding & Appearance',
        subtitle: 'Site identity, color tokens & typography',
        icon: Palette,
        preview: true,
        tabs: [
            { id: 'colors', label: 'Colors & Type' },
            { id: 'identity', label: 'Site Identity' },
            { id: 'eggs', label: 'Egg Images' },
        ],
    },
    {
        id: 'layout',
        label: 'Layout & Backgrounds',
        title: 'Layout & Backgrounds',
        subtitle: 'Shell structure, server grid & page backdrops',
        icon: LayoutDashboard,
        preview: true,
        tabs: [
            { id: 'shell', label: 'Shell & Grid' },
            { id: 'console', label: 'Console' },
            { id: 'backgrounds', label: 'Backgrounds' },
        ],
    },
    {
        id: 'links',
        label: 'Navigation & Links',
        title: 'Navigation & Links',
        subtitle: 'Customize sidebar groups & egg visibility',
        icon: ListTree,
        preview: true,
    },
    {
        id: 'integrations',
        label: 'Integrations, OAuth & SEO',
        title: 'Integrations, OAuth & SEO',
        subtitle: 'Authentication providers, billing, captcha & search metadata',
        icon: Share2,
        preview: true,
        tabs: [
            { id: 'oauth', label: 'OAuth & Auth' },
            { id: 'billing', label: 'Billing & Bot' },
            { id: 'seo', label: 'SEO & Meta' },
        ],
    },
    {
        id: 'addons',
        label: 'Plasma Addons',
        title: 'Plasma Addons',
        subtitle: 'Modules that add features to this panel.',
        icon: Package,
        preview: false,
    },
    {
        id: 'eggs',
        label: 'Egg Catalogue',
        title: 'Egg Catalogue',
        subtitle: 'Install verified Pterodactyl eggs or import a custom JSON definition in one click.',
        icon: Egg,
        preview: false,
    },
    {
        id: 'system',
        label: 'System & Panel Rules',
        title: 'System & Panel Rules',
        subtitle: 'Console, backups, startup permissions, SFTP & translations',
        icon: SlidersHorizontal,
        preview: true,
        tabs: [
            { id: 'console', label: 'Console' },
            { id: 'startup', label: 'Startup' },
            { id: 'files', label: 'Files/SFTP' },
            { id: 'languages', label: 'Languages' },
        ],
    },
    {
        id: 'announcements',
        label: 'Announcements',
        title: 'Announcements',
        subtitle: 'Notices shown above the server pages',
        icon: Megaphone,
        preview: true,
    },
];

const VIEWPORTS: readonly { readonly id: Viewport; readonly label: string; readonly icon: LucideIcon }[] = [
    { id: 'desktop', label: 'Desktop', icon: Monitor },
    { id: 'tablet', label: 'Tablet', icon: Tablet },
    { id: 'mobile', label: 'Mobile', icon: Smartphone },
];

/** Where the fields of each search group live: the section and the sub-tab that shows them. */
const SEARCH_DESTINATIONS: Readonly<Record<string, readonly [SectionId, string]>> = {
    Branding: ['branding', 'identity'],
    'Discord integration': ['branding', 'identity'],
    Navbar: ['branding', 'identity'],
    'Dark palette': ['branding', 'colors'],
    'Light palette': ['branding', 'colors'],
    'Shape and type': ['branding', 'colors'],
    'Server card': ['layout', 'shell'],
    'Power controls': ['layout', 'shell'],
    'Stat cards': ['layout', 'shell'],
    'Sidebar item style': ['layout', 'shell'],
    'Login page': ['layout', 'shell'],
    'Side console': ['layout', 'console'],
    'Billing integration': ['integrations', 'billing'],
    'RAM upgrade alert': ['integrations', 'billing'],
    'Player count': ['integrations', 'billing'],
    'Public registration': ['integrations', 'oauth'],
    Captcha: ['integrations', 'oauth'],
    'Trash can': ['system', 'files'],
    'Shell and grid': ['layout', 'shell'],
    'Live usage': ['layout', 'console'],
    Backgrounds: ['layout', 'backgrounds'],
    'Console rules': ['system', 'console'],
    'Startup permissions': ['system', 'startup'],
    'Files and SFTP': ['system', 'files'],
    Languages: ['system', 'languages'],
    'Search visibility': ['integrations', 'seo'],
};

/** The section and sub-tab a search result opens, as the editor names them. */
function searchLocation(result: SearchResult): string {
    const [sectionId, tabId] = searchDestination(result);
    const section = EDITOR_SECTIONS.find((entry) => entry.id === sectionId);
    const tab = section?.tabs?.find((entry) => entry.id === tabId);

    return tab === undefined ? (section?.label ?? sectionId) : `${section?.label ?? sectionId} / ${tab.label}`;
}

function searchDestination({ key, section }: SearchResult): readonly [SectionId, string] {
    // The gradient colours are listed with the login page but edited with the backgrounds.
    if (key.startsWith('login_panel_gradient_')) return ['layout', 'backgrounds'];

    return SEARCH_DESTINATIONS[section] ?? ['branding', 'colors'];
}

function sectionFromSearch(search: unknown): SectionId | null {
    if (typeof search !== 'object' || search === null || !('section' in search)) return null;
    const value = (search as { readonly section?: unknown }).section;

    return EDITOR_SECTIONS.some((section) => section.id === value) ? (value as SectionId) : null;
}

function syncSectionUrl(section: SectionId): void {
    try {
        const url = new URL(window.location.href);
        if (section === 'branding') url.searchParams.delete('section');
        else url.searchParams.set('section', section);
        window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
        // URL updates are a convenience; the editor works without them.
    }
}

function readTextFile(file: File): Promise<string> {
    if (typeof file.text === 'function') return file.text();

    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
        reader.readAsText(file);
    });
}

export default function ThemeEditorV2() {
    const queryClient = useQueryClient();
    const location = usePanelLocation();
    const navigate = usePanelNavigate();
    const { scheme, setScheme } = useTheme();
    const providerQuery = useQuery({
        queryKey: PROVIDER_QUERY_KEY,
        queryFn: ({ signal }) => fetchProviderSettings(signal),
        retry: 1,
    });
    const themeQuery = useQuery({
        queryKey: THEME_QUERY_KEY,
        queryFn: ({ signal }) => fetchThemeSettings(signal),
        retry: 1,
    });

    const [section, setSection] = useState<SectionId>(() => sectionFromSearch(location.search) ?? 'branding');
    const [tab, setTab] = useState<string>(
        () =>
            EDITOR_SECTIONS.find((entry) => entry.id === (sectionFromSearch(location.search) ?? 'branding'))?.tabs?.[0]
                ?.id ?? ''
    );
    const [search, setSearch] = useState('');
    const [draft, setDraft] = useState<EditorSnapshot | null>(null);
    const [saved, setSaved] = useState<EditorSnapshot | null>(null);
    const darkLogo = draft?.theme.logo_dark;
    const logo = useBrandLogo(typeof darkLogo === 'string' ? darkLogo : null);
    const [secrets, setSecrets] = useState(emptySecretForm);
    const [saving, setSaving] = useState(false);
    const [banner, setBanner] = useState<{ readonly kind: 'save' | 'import'; readonly message: string } | null>(null);
    const [importing, setImporting] = useState(false);
    const [resetFormRequested, setResetFormRequested] = useState(false);
    const [transferOpen, setTransferOpen] = useState(false);
    const [focusRequest, setFocusRequest] = useState<{ readonly key: string; readonly nonce: number } | null>(null);
    const [viewport, setViewport] = useState<Viewport>('desktop');
    const [refreshTick, setRefreshTick] = useState(0);
    const [previewPage, setPreviewPage] = useState<PreviewPage>('dashboard');
    /** null follows the editor's own scheme. */
    const [previewScheme, setPreviewScheme] = useState<'dark' | 'light' | null>(null);
    const [changedKey, setChangedKey] = useState<string | null>(null);
    const importRef = useRef<HTMLInputElement>(null);

    const term = search.trim();
    const loading = providerQuery.isPending || themeQuery.isPending;
    const loadError = providerQuery.isError ? providerQuery.error : themeQuery.isError ? themeQuery.error : null;
    const activeSection = EDITOR_SECTIONS.find((entry) => entry.id === section) ?? EDITOR_SECTIONS[0]!;

    const secretConfigured = useMemo(
        () => secretConfiguredFromSettings(providerQuery.data ?? []),
        [providerQuery.data]
    );

    useEffect(() => {
        if (draft !== null || providerQuery.data === undefined || themeQuery.data === undefined) return;
        const next: EditorSnapshot = {
            provider: providerFormFromSettings(providerQuery.data),
            theme: themeFormFromSettings(themeQuery.data),
        };
        setDraft(next);
        setSaved(next);
    }, [draft, providerQuery.data, themeQuery.data]);

    // The shell plays the opening animation over the page until this says there is an editor to reveal.
    useAnnounceEditor(draft !== null || loadError !== null);

    // The draft overlays the whole page while the editor is open; leaving shows the saved values.
    const previewDraft = draft !== null ? draft.theme : null;
    useEffect(() => {
        setThemeSettingsPreview(previewDraft);
    }, [previewDraft]);
    const providerDraft = draft !== null ? draft.provider : null;
    useEffect(() => {
        setProviderConfigPreview(providerDraft === null ? null : providerPayloadFromForm(providerDraft));
    }, [providerDraft]);

    useEffect(
        () => () => {
            setThemeSettingsPreview(null);
            setProviderConfigPreview(null);
        },
        []
    );

    useEffect(() => {
        if (focusRequest === null) return;
        const wrapper = document.getElementById(fieldElementId(focusRequest.key));
        if (wrapper === null) {
            setFocusRequest(null);
            return;
        }
        if (typeof wrapper.scrollIntoView === 'function') wrapper.scrollIntoView({ block: 'center' });
        const control =
            wrapper.querySelector<HTMLElement>(
                'input:not([type="file"]):not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'
            ) ?? wrapper.querySelector<HTMLElement>('button, input[type="file"]');
        control?.focus();
        setFocusRequest(null);
    }, [focusRequest, section, search]);

    const hasPendingSecrets = SECRET_KEYS.some((key) => secrets[key].trim() !== '');
    const dirty = draft !== null && saved !== null && (!sameSnapshot(draft, saved) || hasPendingSecrets);

    useNavigationBlocker(dirty, {
        confirm: () => window.confirm(UNSAVED_MESSAGE),
    });

    const selectSection = (next: SectionId) => {
        setSection(next);
        setTab(EDITOR_SECTIONS.find((entry) => entry.id === next)?.tabs?.[0]?.id ?? '');
        setSearch('');
        setFocusRequest(null);
        setTransferOpen(false);
        syncSectionUrl(next);
    };

    // A section or tab opens the preview on the page it is about.
    useEffect(() => {
        setPreviewPage(initialPreviewPage(section, tab));
        setChangedKey(null);
    }, [section, tab]);

    const onRailKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
        let nextIndex: number | null = null;
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') nextIndex = (index + 1) % EDITOR_SECTIONS.length;
        if (event.key === 'ArrowUp' || event.key === 'ArrowLeft')
            nextIndex = (index - 1 + EDITOR_SECTIONS.length) % EDITOR_SECTIONS.length;
        if (event.key === 'Home') nextIndex = 0;
        if (event.key === 'End') nextIndex = EDITOR_SECTIONS.length - 1;
        if (nextIndex === null) return;
        const next = EDITOR_SECTIONS[nextIndex];
        if (next === undefined) return;
        event.preventDefault();
        selectSection(next.id);
        window.setTimeout(() => document.getElementById(`plasma-v2-rail-${next.id}`)?.focus(), 0);
    };

    /** Opens the page (and scheme) where a changed setting shows, or says what it does. */
    const showSetting = (key: string, value: unknown) => {
        const target = previewTarget(key);
        if (target.page !== undefined)
            setPreviewPage(typeof target.page === 'function' ? target.page(value) : target.page);
        if (target.scheme !== undefined) setPreviewScheme(target.scheme);
        setChangedKey(key);
    };

    const updateProvider = (key: ProviderFieldKey, value: string | boolean) => {
        showSetting(key, value);
        setDraft((current) =>
            current === null ? current : { ...current, provider: { ...current.provider, [key]: value } }
        );
    };

    const updateTheme = (patch: Partial<ThemeForm>) => {
        const changed = Object.entries(patch);
        // A preset writes the whole palette at once; the page and scheme on screen stay.
        if (changed.length === 1) for (const [key, value] of changed) showSetting(key, value);
        setDraft((current) => (current === null ? current : { ...current, theme: { ...current.theme, ...patch } }));
    };

    const updateSecret = (key: SecretKey, value: string) => {
        setSecrets((current) => ({ ...current, [key]: value }));
    };

    const changeImage = async (key: ThemeImageKey, file: File | null) => {
        try {
            const list = file === null ? await clearThemeImage(key) : await uploadAnyThemeImage(key, file);
            queryClient.setQueryData(THEME_QUERY_KEY, list);
            const changed = list.find((setting) => setting.key === key);
            const nextValue = typeof changed?.value === 'string' && changed.value !== '' ? changed.value : null;
            setDraft((current) =>
                current === null ? current : { ...current, theme: { ...current.theme, [key]: nextValue } }
            );
            setSaved((current) =>
                current === null ? current : { ...current, theme: { ...current.theme, [key]: nextValue } }
            );
            publishSavedChange({ theme: { [key]: nextValue } });
            showSetting(key, nextValue);
            toast.success(file === null ? `${THEME_COPY[key].label} removed.` : `${THEME_COPY[key].label} updated.`);
        } catch (cause) {
            toast.error(describeApiError(cause));
            throw cause;
        }
    };

    const save = async () => {
        if (draft === null || saving) return;
        setSaving(true);
        setBanner(null);
        try {
            const providerPayload: ProviderPayload = {
                ...providerPayloadFromForm(draft.provider),
                ...secretPayloadFromForm(secrets),
            };
            const [providerSchema, themeSettings] = await Promise.all([
                saveProviderSettings(providerPayload),
                saveThemeSettings(themePayloadFromForm(draft.theme)),
            ]);
            queryClient.setQueryData(PROVIDER_QUERY_KEY, providerSchema);
            queryClient.setQueryData(THEME_QUERY_KEY, themeSettings);
            const next: EditorSnapshot = {
                provider: providerFormFromSettings(providerSchema),
                theme: themeFormFromSettings(themeSettings),
            };
            // The form stays editable while the request runs: keep whatever was typed meanwhile.
            setDraft((current) => (current === draft ? next : current));
            setSaved(next);
            setSecrets((current) => (current === secrets ? emptySecretForm() : current));
            publishSavedChange({ theme: next.theme, provider: providerPayloadFromForm(next.provider) });
            toast.success('Changes saved.');
        } catch (cause) {
            const message = describeApiError(cause);
            setBanner({ kind: 'save', message });
            toast.error(message);
        } finally {
            setSaving(false);
        }
    };

    const exportJson = () => {
        if (draft === null) return;
        try {
            const text = serializeExport(draft);
            const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = EXPORT_FILENAME;
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 0);
            toast.success('Settings exported. Secrets are not included.');
            setTransferOpen(false);
        } catch (cause) {
            toast.error(`Export failed. ${describeApiError(cause)}`);
        }
    };

    const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file === undefined || draft === null) return;
        setImporting(true);
        try {
            const text = await readTextFile(file);
            const outcome = parseImport(text);
            if (!outcome.ok) {
                setBanner({ kind: 'import', message: outcome.error });
                toast.error(`Import failed. ${outcome.error}`);
                return;
            }
            setDraft({
                provider: { ...draft.provider, ...outcome.provider },
                theme: { ...draft.theme, ...outcome.theme },
            });
            setBanner(null);
            setSearch('');
            toast.success(
                `Imported ${outcome.keys.length} setting${outcome.keys.length === 1 ? '' : 's'}. Review the form, then save.`
            );
        } catch {
            setBanner({ kind: 'import', message: 'Could not read that file.' });
            toast.error('Import failed. Could not read that file.');
        } finally {
            setImporting(false);
        }
    };

    const results = term !== '' ? searchSettings(term) : [];

    const jumpToResult = (result: SearchResult) => {
        const [nextSection, nextTab] = searchDestination(result);
        selectSection(nextSection);
        setTab(nextTab);
        setFocusRequest({ key: result.key, nonce: Date.now() });
    };

    const retryLoad = () => {
        void providerQuery.refetch();
        void themeQuery.refetch();
    };

    if (loadError !== null) {
        return (
            <div
                className='fixed inset-0 z-50 flex items-center justify-center bg-light-surface p-2xl dark:bg-dark-surface'
                data-plasma-editor
            >
                <ErrorState
                    layout='page'
                    message={describeApiError(loadError)}
                    onRetry={retryLoad}
                    retrying={providerQuery.isFetching || themeQuery.isFetching}
                />
            </div>
        );
    }

    const sectionProps: SectionProps | null =
        draft === null
            ? null
            : {
                  provider: draft.provider,
                  theme: draft.theme,
                  secrets,
                  secretConfigured,
                  onProvider: updateProvider,
                  onSecret: updateSecret,
                  onTheme: updateTheme,
                  onImage: changeImage,
                  search: term,
                  tab,
                  onTab: setTab,
                  onPreview: ({ page, scheme: shown }) => {
                      if (page !== undefined) setPreviewPage(page);
                      if (shown !== undefined) setPreviewScheme(shown);
                  },
              };
    const shownScheme = previewScheme ?? (scheme === 'light' ? 'light' : 'dark');
    const settingValues: Readonly<Record<string, unknown>> = { ...draft?.provider, ...draft?.theme };
    const note = changedKey === null ? null : previewNote(changedKey, settingValues);

    return (
        <div
            className='plasma-v2 fixed inset-0 z-50 flex h-screen w-full overflow-hidden bg-light-surface font-body text-light-on-surface antialiased dark:bg-dark-surface dark:text-dark-on-surface'
            data-plasma-editor
        >
            {/* Section rail */}
            <aside
                aria-label='Theme Editor sections'
                className='z-30 flex w-16 shrink-0 flex-col items-center justify-between border-r border-light-outline bg-light-surface-container/80 py-lg backdrop-blur-md dark:border-dark-outline dark:bg-dark-surface-container/80'
            >
                <div className='flex flex-col items-center gap-sm'>
                    {logo.url === null ? (
                        <PlasmaMark className='mb-sm h-9 w-9' />
                    ) : (
                        <img src={logo.url} alt='' onError={logo.onError} className='mb-sm h-9 w-9 object-contain' />
                    )}
                    {EDITOR_SECTIONS.map((entry, index) => {
                        const Glyph = entry.icon;
                        const active = entry.id === section;

                        return (
                            <button
                                key={entry.id}
                                id={`plasma-v2-rail-${entry.id}`}
                                type='button'
                                title={entry.label}
                                aria-label={entry.label}
                                aria-current={active ? 'page' : undefined}
                                onClick={() => selectSection(entry.id)}
                                onKeyDown={(event) => onRailKeyDown(event, index)}
                                className={
                                    active
                                        ? 'flex h-10 w-10 items-center justify-center rounded-sm bg-light-primary text-light-on-primary transition-colors dark:bg-dark-primary dark:text-dark-on-primary'
                                        : 'flex h-10 w-10 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface'
                                }
                            >
                                <Glyph className='size-5' aria-hidden />
                            </button>
                        );
                    })}
                </div>

                <div className='flex flex-col items-center gap-sm'>
                    <button
                        type='button'
                        aria-label='Toggle color scheme'
                        title='Toggle color scheme'
                        onClick={() => setScheme(scheme === 'dark' ? 'light' : 'dark')}
                        className='flex h-10 w-10 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface'
                    >
                        {scheme === 'dark' ? (
                            <Sun className='size-5' aria-hidden />
                        ) : (
                            <Moon className='size-5' aria-hidden />
                        )}
                    </button>
                    <button
                        type='button'
                        aria-label='Back to Admin'
                        title='Back to Admin'
                        onClick={() => void navigate({ to: '/panel/extensions' })}
                        className='flex h-10 w-10 items-center justify-center rounded-sm text-light-on-surface-variant transition-colors hover:bg-light-surface-container-high hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high dark:hover:text-dark-on-surface'
                    >
                        <ArrowLeft className='size-5' aria-hidden />
                    </button>
                </div>
            </aside>

            {/* Controls column */}
            {activeSection.preview && (
                <section
                    aria-label={`${activeSection.title} controls`}
                    className='flex min-h-0 w-[420px] shrink-0 flex-col justify-between border-r border-light-outline bg-light-surface-container/60 dark:border-dark-outline dark:bg-dark-surface-container/60'
                >
                    <div className='flex min-h-0 flex-col'>
                        <div className='flex flex-col gap-md border-b border-light-outline p-lg dark:border-dark-outline'>
                            <label className='flex h-9 items-center gap-sm rounded-sm border border-light-outline bg-light-surface px-md focus-within:border-light-primary dark:border-dark-outline dark:bg-dark-surface dark:focus-within:border-dark-primary'>
                                <Search
                                    className='size-4 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                    aria-hidden
                                />
                                <input
                                    type='search'
                                    placeholder='Search settings...'
                                    aria-label='Search theme settings'
                                    className='w-full border-0 bg-transparent p-0 font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-0 dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant'
                                    value={search}
                                    onChange={(event) => setSearch(event.currentTarget.value)}
                                />
                                {search !== '' && (
                                    <button
                                        type='button'
                                        aria-label='Clear search'
                                        onClick={() => setSearch('')}
                                        className='text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                    >
                                        <X className='size-4' aria-hidden />
                                    </button>
                                )}
                            </label>

                            <div className='flex min-w-0 flex-col'>
                                <h1 className='font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface'>
                                    {activeSection.title}
                                </h1>
                                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                    {activeSection.subtitle}
                                </p>
                            </div>

                            {activeSection.tabs !== undefined && (
                                <div
                                    role='tablist'
                                    aria-label={`${activeSection.title} subsections`}
                                    className='grid auto-cols-fr grid-flow-col rounded-sm border border-light-outline bg-light-surface p-xs dark:border-dark-outline dark:bg-dark-surface'
                                >
                                    {activeSection.tabs.map((entry) => {
                                        const active = entry.id === tab;

                                        return (
                                            <button
                                                key={entry.id}
                                                type='button'
                                                role='tab'
                                                aria-selected={active}
                                                onClick={() => setTab(entry.id)}
                                                className={
                                                    active
                                                        ? 'h-8 rounded-sm bg-light-surface-container-high px-sm font-label text-label-sm text-light-on-surface transition-colors dark:bg-dark-surface-container-high dark:text-dark-on-surface'
                                                        : 'h-8 rounded-sm px-sm font-label text-label-sm text-light-on-surface-variant transition-colors hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                                                }
                                            >
                                                {entry.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className='plasma-v2-scroll min-h-0 flex-1 overflow-y-auto'>
                            {loading || sectionProps === null ? (
                                <div
                                    className='flex flex-col gap-md p-lg'
                                    aria-busy='true'
                                    aria-label='Loading the theme editor'
                                >
                                    {[0, 1, 2, 3].map((index) => (
                                        <Skeleton key={index} className='h-16 w-full rounded-md' />
                                    ))}
                                </div>
                            ) : term !== '' ? (
                                <SearchResults term={term} results={results} onJump={jumpToResult} />
                            ) : (
                                <>
                                    {section === 'branding' && <BrandingSection {...sectionProps} />}
                                    {section === 'layout' && <LayoutSection {...sectionProps} />}
                                    {section === 'links' && <LinksSection {...sectionProps} />}
                                    {section === 'integrations' && <IntegrationsSection {...sectionProps} />}
                                    {section === 'system' && <SystemSection {...sectionProps} />}
                                    {section === 'announcements' && <AnnouncementsSection {...sectionProps} />}
                                </>
                            )}
                        </div>
                    </div>

                    <footer className='sticky bottom-0 flex items-center justify-between gap-sm border-t border-light-outline bg-light-surface-container/90 p-md backdrop-blur-md dark:border-dark-outline dark:bg-dark-surface-container/90'>
                        <div className='relative flex items-center gap-xs'>
                            <button
                                type='button'
                                aria-label='Reset changes'
                                title='Discard unsaved changes'
                                onClick={() => setResetFormRequested(true)}
                                disabled={!dirty || saving}
                                className='flex h-9 w-9 items-center justify-center rounded-sm border border-light-outline bg-light-surface text-light-error transition-colors hover:bg-light-error/10 disabled:opacity-40 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-error dark:hover:bg-dark-error/10'
                            >
                                <RotateCcw className='size-4' aria-hidden />
                            </button>
                            <button
                                type='button'
                                aria-label='Import or export theme JSON'
                                title='Import / Export'
                                aria-expanded={transferOpen}
                                onClick={() => setTransferOpen((open) => !open)}
                                className='flex h-9 w-9 items-center justify-center rounded-sm border border-light-outline bg-light-surface text-light-on-surface-variant transition-colors hover:text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                            >
                                <ArrowUpDown className='size-4' aria-hidden />
                            </button>
                            {transferOpen && (
                                <div className='absolute bottom-11 left-0 z-20 flex w-48 flex-col gap-xs rounded-md border border-light-outline bg-light-surface p-xs shadow-lg dark:border-dark-outline dark:bg-dark-surface'>
                                    <button
                                        type='button'
                                        onClick={exportJson}
                                        className='flex h-8 items-center gap-sm rounded-sm px-sm text-left font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-high dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high'
                                    >
                                        <Download className='size-4' aria-hidden /> Export JSON
                                    </button>
                                    <button
                                        type='button'
                                        onClick={() => importRef.current?.click()}
                                        disabled={importing}
                                        className='flex h-8 items-center gap-sm rounded-sm px-sm text-left font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-high disabled:opacity-50 dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high'
                                    >
                                        <Upload className='size-4' aria-hidden /> Import JSON
                                    </button>
                                </div>
                            )}
                            <input
                                ref={importRef}
                                type='file'
                                accept='.json,application/json'
                                className='sr-only'
                                tabIndex={-1}
                                aria-label='Import settings JSON file'
                                onChange={(event) => void importFile(event)}
                            />
                        </div>

                        <button
                            type='button'
                            onClick={() => void save()}
                            disabled={!dirty || saving}
                            className='flex h-9 flex-1 items-center justify-center gap-sm rounded-sm bg-light-primary px-lg font-label text-label-md text-light-on-primary transition-opacity hover:opacity-90 disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary'
                        >
                            <Save className='size-4' aria-hidden />
                            {saving ? 'Saving…' : 'Save Changes'}
                        </button>
                    </footer>
                </section>
            )}

            {/* Preview / content area */}
            <div className='flex min-w-0 flex-1 flex-col gap-md bg-light-surface p-lg dark:bg-dark-surface'>
                {activeSection.preview ? (
                    <>
                        <header className='flex flex-wrap items-center justify-between gap-md'>
                            <div
                                className='inline-flex items-center rounded-sm border border-light-outline bg-light-surface-container p-xs dark:border-dark-outline dark:bg-dark-surface-container'
                                role='group'
                                aria-label='Preview viewport'
                            >
                                {VIEWPORTS.map((entry) => {
                                    const Glyph = entry.icon;
                                    const active = entry.id === viewport;

                                    return (
                                        <button
                                            key={entry.id}
                                            type='button'
                                            aria-pressed={active}
                                            onClick={() => setViewport(entry.id)}
                                            className={
                                                active
                                                    ? 'inline-flex h-7 items-center gap-xs rounded-sm bg-light-surface-container-high px-md font-label text-label-sm text-light-on-surface dark:bg-dark-surface-container-high dark:text-dark-on-surface'
                                                    : 'inline-flex h-7 items-center gap-xs rounded-sm px-md font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                                            }
                                        >
                                            <Glyph className='size-4' aria-hidden />
                                            <span>{entry.label}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className='flex flex-1 flex-wrap items-center justify-center gap-sm'>
                                <select
                                    aria-label='Preview page'
                                    value={previewPage}
                                    onChange={(event) => {
                                        const next = PREVIEW_PAGES.find(({ id }) => id === event.currentTarget.value);
                                        if (next !== undefined) setPreviewPage(next.id);
                                    }}
                                    className='h-8 rounded-sm border border-light-outline bg-light-surface-container px-md font-label text-label-sm text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface py-0 pr-2xl'
                                >
                                    {PREVIEW_PAGES.map((entry) => (
                                        <option key={entry.id} value={entry.id}>
                                            {entry.label}
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type='button'
                                    onClick={() => setPreviewScheme(shownScheme === 'dark' ? 'light' : 'dark')}
                                    className='h-8 rounded-sm border border-light-outline bg-light-surface-container px-md font-label text-label-sm text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface inline-flex items-center gap-xs'
                                >
                                    {shownScheme === 'dark' ? (
                                        <Moon className='size-4' aria-hidden />
                                    ) : (
                                        <Sun className='size-4' aria-hidden />
                                    )}
                                    <span>{shownScheme === 'dark' ? 'Dark preview' : 'Light preview'}</span>
                                </button>
                            </div>

                            <button
                                type='button'
                                onClick={() => setRefreshTick((tick) => tick + 1)}
                                className='inline-flex h-8 items-center gap-xs rounded-sm border border-light-outline bg-light-surface-container px-md font-label text-label-sm text-light-on-surface-variant transition-colors hover:text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface'
                            >
                                <RefreshCw className='size-4' aria-hidden />
                                <span>Refresh</span>
                            </button>
                        </header>

                        {note !== null && (
                            <p
                                role='status'
                                className='flex items-center gap-sm rounded-sm border border-light-outline bg-light-surface-container px-md py-sm font-body text-body-sm text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-container dark:text-dark-on-surface'
                                data-plasma-setting-note={changedKey}
                            >
                                <Info
                                    className='size-4 shrink-0 text-light-primary dark:text-dark-primary-text'
                                    aria-hidden
                                />
                                {note}
                            </p>
                        )}

                        <div className='flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-light-outline bg-light-surface dark:border-dark-outline dark:bg-dark-surface'>
                            {sectionProps !== null && (
                                <PreviewPane
                                    key={refreshTick}
                                    page={previewPage}
                                    viewport={viewport}
                                    scheme={shownScheme}
                                />
                            )}
                        </div>
                    </>
                ) : sectionProps !== null ? (
                    <div className='flex min-h-0 flex-1 flex-col overflow-y-auto'>
                        {section === 'addons' ? <AddonsSection /> : <EggCatalogueSection {...sectionProps} full />}
                    </div>
                ) : null}
            </div>

            {banner !== null && (
                <div
                    role='alert'
                    className='plasma-editor-banner fixed right-lg bottom-20 left-1/2 z-[60] w-[min(560px,calc(100vw-2rem))] -translate-x-1/2'
                >
                    <span className='plasma-editor-banner-text'>
                        <strong>{banner.kind === 'import' ? 'Import failed.' : 'Could not save.'}</strong>{' '}
                        {banner.message}
                    </span>
                    <button
                        type='button'
                        aria-label='Dismiss error'
                        onClick={() => setBanner(null)}
                        className='shrink-0'
                    >
                        <X className='size-4' aria-hidden />
                    </button>
                </div>
            )}

            <ConfirmDialog
                open={resetFormRequested}
                onClose={() => setResetFormRequested(false)}
                title='Reset the form?'
                description='Discard every unsaved change and restore the form to the last saved values. Stored secrets and uploaded images stay as they are.'
                confirmLabel='Discard changes'
                tone='warning'
                onConfirm={() => {
                    setResetFormRequested(false);
                    setDraft(saved);
                    setSecrets(emptySecretForm());
                    setBanner(null);
                    setSearch('');
                    setFocusRequest(null);
                }}
            />
        </div>
    );
}

interface SearchResultsProps {
    readonly term: string;
    readonly results: readonly SearchResult[];
    readonly onJump: (result: SearchResult) => void;
}

function SearchResults({ term, results, onJump }: SearchResultsProps) {
    return (
        <div className='flex flex-col gap-md p-lg'>
            <div className='flex flex-col gap-xs'>
                <h2 className='font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                    Settings search
                </h2>
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {results.length === 0
                        ? `No settings match “${term}”. Try a colour, a component or a setting such as captcha.`
                        : `${results.length} setting${results.length === 1 ? '' : 's'} match “${term}”. Choose one to jump to its field.`}
                </p>
            </div>
            {results.length > 0 && (
                <ul className='flex flex-col gap-xs' aria-label='Settings matching the search'>
                    {results.map((result) => (
                        <li key={result.id}>
                            <button
                                type='button'
                                onClick={() => onJump(result)}
                                className='flex w-full flex-col gap-xs rounded-sm border border-light-outline bg-light-surface px-sm py-xs text-left transition-colors hover:border-light-primary/50 dark:border-dark-outline dark:bg-dark-surface dark:hover:border-dark-primary/50'
                            >
                                <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                                    {result.label}
                                </span>
                                <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                    {result.help}
                                </span>
                                <span className='font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                                    {searchLocation(result)}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

export { IMPORT_HINT };
