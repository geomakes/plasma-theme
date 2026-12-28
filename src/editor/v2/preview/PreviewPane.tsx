import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQuery, type DefaultedQueryObserverOptions } from '@tanstack/react-query';
import type { ViewProps } from '@pterodactyl/sdk/theme';
import { Ban, SearchCheck } from 'lucide-react';
import AccountOverviewPage from '../../../account/AccountOverviewPage';
import { AuthBrandContext } from '../../../auth/authBrand';
import LoginPage from '../../../auth/LoginPage';
import { OAUTH_PROVIDERS_QUERY_KEY, useOAuthProviders } from '../../../auth/oauth';
import { ServerSidebarFooter } from '../../../billing';
import { billingQueryKey, type BillingSummary } from '../../../billing/billingApi';
import ConsolePage from '../../../console/ConsolePage';
import { PanelHostContext, type PanelHost } from '../../../core/panelHost';
import { usePlasmaSettings } from '../../../core/themeSettings';
import { dashboardQueryKeys, useEggImages } from '../../../dashboard/dashboardApi';
import ServerList from '../../../dashboard/ServerList';
import FilesPage from '../../../files/FilesPage';
import { announcementsQueryKey, type Announcement } from '../../../overview/announcementFeed';
import ServerOverview from '../../../overview/ServerOverview';
import AppLayout from '../../../shell/AppLayout';
import { PageFooter } from '../../../shell/PageFooter';
import { PLASMA_LINKS_QUERY_KEY, usePlasmaLinks } from '../../../shell/plasmaLinks';
import ServerLayout from '../../../shell/ServerLayout';
import StartupPage from '../../../startup/StartupPage';
import { fetchAnnouncements } from '../../editorApi';
import { ANNOUNCEMENT_QUERY_KEY } from '../sections/announcements/announcementModel';
import { useAnnouncementPreview, type AnnouncementDraft } from '../sections/announcements/announcementPreviewStore';
import type { Viewport } from '../types';
import { PreviewFrame } from './PreviewFrame';
import { PREVIEW_PAGES, type PreviewPage } from './previewTargets';
import { sampleResources, sampleServers, type SampleServer } from './sampleServer';
import { sampleApp, sampleCard, sampleLogin, sampleServerLayout, sampleUser, sampleViews } from './sampleViews';

/** Holds only what the preview puts in it: the sample servers do not exist, so nothing may be fetched. */
class SampleQueryClient extends QueryClient {
    override defaultQueryOptions(options: never): never {
        const defaulted = super.defaultQueryOptions(options) as DefaultedQueryObserverOptions;

        return { ...defaulted, enabled: false, refetchInterval: false } as never;
    }
}

const SAMPLE_BILLING: BillingSummary = {
    enabled: true,
    configured: true,
    serviceId: '1042',
    productName: 'Premium 4 GB',
    status: 'Active',
    amount: '$12.00',
    billingCycle: 'Monthly',
    nextDueDate: '2027-01-15',
};

function draftAnnouncement(draft: AnnouncementDraft): Announcement {
    return {
        id: draft.id ?? 0,
        enabled: draft.enabled,
        variation: draft.variation,
        placement: draft.placement,
        type: draft.type,
        icon: draft.icon === '' ? null : draft.icon,
        title: draft.title,
        text: draft.text,
        button_label: draft.buttonLabel === '' ? null : draft.buttonLabel,
        button_link: draft.buttonLink === '' ? null : draft.buttonLink,
        is_permanent: true,
        expires_at: null,
        order: 0,
    };
}

/** The announcements the panel would show now, with the one being written in its place. */
function usePreviewAnnouncements(): readonly Announcement[] {
    const { data = [] } = useQuery({
        queryKey: ANNOUNCEMENT_QUERY_KEY,
        queryFn: ({ signal }) => fetchAnnouncements(signal),
    });
    const { draft } = useAnnouncementPreview();

    return useMemo(() => {
        const listed =
            draft === null ? data : data.map((item) => (item.id === draft.id ? draftAnnouncement(draft) : item));
        const all = draft !== null && draft.id === null ? [draftAnnouncement(draft), ...listed] : listed;

        return all.filter(({ enabled }) => enabled);
    }, [data, draft]);
}

/** The preview's query cache, following the administrator's real links, images and announcements. */
function useSampleQueries(sample: SampleServer): QueryClient {
    const [client] = useState(() => new SampleQueryClient());
    const links = usePlasmaLinks();
    const { data: images } = useEggImages();
    const { data: oauth } = useOAuthProviders();
    const announcements = usePreviewAnnouncements();
    const { uuid } = sample.server.attributes;
    const eggUuid = Object.keys(images ?? {})[0] ?? null;

    useLayoutEffect(() => {
        client.setQueryData(PLASMA_LINKS_QUERY_KEY, links);
        client.setQueryData(dashboardQueryKeys.folders(), { data: [], server_ids_in_folders: [] });
        client.setQueryData(dashboardQueryKeys.eggImages(), images ?? {});
        client.setQueryData(['plasma', 'server-egg', uuid], eggUuid);
        client.setQueryData(OAUTH_PROVIDERS_QUERY_KEY, oauth ?? []);
        client.setQueryData(announcementsQueryKey(uuid), announcements);
        client.setQueryData(billingQueryKey(uuid), SAMPLE_BILLING);
    }, [announcements, client, eggUuid, images, links, oauth, uuid]);

    return client;
}

const Default = () => null;

/** How a search engine would list the panel. */
function SearchResultPreview() {
    const { seo_indexing: indexing, seo_meta_title: title, seo_meta_description: description } = usePlasmaSettings();
    const Glyph = indexing ? SearchCheck : Ban;

    return (
        <main className='flex min-h-screen flex-col items-center justify-center gap-lg bg-light-surface p-xl dark:bg-dark-surface'>
            <article className='flex w-full max-w-[600px] flex-col gap-xs rounded-lg border border-light-outline bg-light-surface-container p-lg dark:border-dark-outline dark:bg-dark-surface-container'>
                <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {window.location.host}
                </span>
                <h1 className='font-headline text-headline-md text-light-secondary dark:text-dark-secondary'>
                    {title.trim() === '' ? 'Plasma' : title}
                </h1>
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {description.trim() === '' ? 'No description set.' : description}
                </p>
            </article>
            <p className='flex items-center gap-sm font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                <Glyph className='size-4' aria-hidden />
                {indexing ? 'Search engines may list this panel.' : 'Search engines are asked not to list this panel.'}
            </p>
        </main>
    );
}

function ServerArea({
    sample,
    scheme,
    logo,
    children,
}: ShellProps & { readonly sample: SampleServer; readonly children: ReactNode }) {
    const layout = sampleServerLayout(sample);

    return (
        <AppLayout model={sampleApp({ kind: 'server', ...layout }, scheme, logo)} Default={Default}>
            <ServerLayout model={layout} Default={Default}>
                {children}
            </ServerLayout>
        </AppLayout>
    );
}

interface ShellProps {
    readonly scheme: 'dark' | 'light';
    readonly logo: string | null;
}

const LOADED = { loading: false, error: null, retry: () => undefined };

function PreviewScreen({
    page,
    servers,
    ...shell
}: ShellProps & { readonly page: PreviewPage; readonly servers: readonly [SampleServer, ...SampleServer[]] }) {
    const [sample] = servers;
    const { server } = sample;

    switch (page) {
        case 'login':
            // On a real page `layout.auth` hands the brand to the login; the preview has no such layout.
            return (
                <AuthBrandContext value={{ name: 'Plasma', logoUrl: shell.logo }}>
                    <LoginPage model={sampleLogin} Default={Default} />
                </AuthBrandContext>
            );
        case 'search':
            return <SearchResultPreview />;
        case 'account':
            return (
                <AppLayout
                    model={sampleApp({ kind: 'account', nav: { items: [] } }, shell.scheme, shell.logo)}
                    Default={Default}
                >
                    <AccountOverviewPage
                        model={{ twoFactorRequired: false, userAvatarsEnabled: false }}
                        Default={Default}
                    />
                </AppLayout>
            );
        case 'dashboard': {
            const running = servers.filter(({ usage }) => usage.state === 'running').length;
            const offline = servers.filter(({ usage }) => usage.state === 'offline').length;
            const model = {
                servers: servers.map((item) => ({ ...sampleCard(item), server: item.server })),
                totals: { servers: servers.length, runningOnPage: running, offlineOnPage: offline },
                loading: false,
                pagination: null,
                scope: 'own',
                canViewOthers: false,
                canCreateServers: true,
                actions: { setPage: () => undefined, setScope: () => undefined },
            } as unknown as ViewProps<'dashboard.serverList'>['model'];

            return (
                <AppLayout model={sampleApp({ kind: 'dashboard' }, shell.scheme, shell.logo)} Default={Default}>
                    <ServerList model={model} Default={Default} />
                    <PageFooter />
                </AppLayout>
            );
        }
        case 'server':
            return (
                <ServerArea {...shell} sample={sample}>
                    <ServerOverview />
                </ServerArea>
            );
        case 'console':
            return (
                <ServerArea {...shell} sample={sample}>
                    <div>
                        <ConsolePage
                            active
                            model={{
                                name: server.attributes.name,
                                description: server.attributes.description,
                                notice: null,
                                server,
                                features: [],
                            }}
                            Default={Default}
                        />
                    </div>
                </ServerArea>
            );
        case 'startup':
            return (
                <ServerArea {...shell} sample={sample}>
                    <StartupPage model={{ ...LOADED, slot: null }} Default={Default} />
                </ServerArea>
            );
        case 'files':
            return (
                <ServerArea {...shell} sample={sample}>
                    <FilesPage model={LOADED} Default={Default} />
                </ServerArea>
            );
    }
}

export interface PreviewPaneProps {
    readonly page: PreviewPage;
    readonly viewport: Viewport;
    readonly scheme: 'dark' | 'light';
}

/**
 * The Theme Editor's live preview: the panel's own pages and shell, drawn with sample servers. The
 * unsaved settings reach them through the same stores the pages always read, so what shows here is
 * what the panel shows after saving.
 */
export function PreviewPane({ page, viewport, scheme }: PreviewPaneProps) {
    const { data: images } = useEggImages();
    const servers = useMemo(() => sampleServers(Object.keys(images ?? {})), [images]);
    const [sample] = servers;
    const client = useSampleQueries(sample);
    const { logo_dark: logo } = usePlasmaSettings();
    const { label, path: pathname } = PREVIEW_PAGES.find(({ id }) => id === page) ?? PREVIEW_PAGES[0];
    const views = useMemo(() => sampleViews(sample, servers), [sample, servers]);

    return (
        <PreviewFrame viewport={viewport} scheme={scheme} label={`Preview: ${label}`}>
            {(frame) => {
                const host: PanelHost = {
                    pathname,
                    window: frame,
                    scheme,
                    user: sampleUser,
                    server: sample.server,
                    resources: sampleResources(sample),
                    views,
                    slots: { 'server.navigation.after': ServerSidebarFooter },
                };

                return (
                    <PanelHostContext value={host}>
                        <QueryClientProvider client={client}>
                            {/* A page keeps its own state (open drawer, chosen tab) only while it is shown. */}
                            <PreviewScreen key={page} page={page} servers={servers} scheme={scheme} logo={logo} />
                        </QueryClientProvider>
                    </PanelHostContext>
                );
            }}
        </PreviewFrame>
    );
}
