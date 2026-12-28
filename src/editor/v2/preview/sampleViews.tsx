import type { ComponentType } from 'react';
import type {
    AppLayoutModel,
    AppSearchModel,
    FieldModel,
    FileManagerEntry,
    FileManagerModel,
    LoginFormModel,
    NavItem,
    ServerGraphsModel,
    ServerLayoutModel,
    ServerPowerModel,
    ServerRunState,
    ServerStatMetric,
    ServerStatsModel,
    ServerTerminalModel,
    StartupVariablesModel,
    TerminalCanvasProps,
    ViewModel,
    ViewName,
    ViewProps,
} from '@pterodactyl/sdk/theme';
import EmailCard from '../../../account/EmailCard';
import ConsoleTerminal from '../../../console/ConsoleTerminal';
import ServerStats from '../../../console/ServerStats';
import type { PanelHost } from '../../../core/panelHost';
import { usePlasmaSettings } from '../../../core/themeSettings';
import ServerCard, { ServerCardAddress, ServerCardIdentity, ServerCardMetrics } from '../../../dashboard/ServerCard';
import FileManager from '../../../files/FileManager';
import FileManagerList from '../../../files/FileManagerList';
import FileManagerSelection from '../../../files/FileManagerSelection';
import FileManagerToolbar from '../../../files/FileManagerToolbar';
import FileDetails from '../../../files/FileDetails';
import ServerCharts from '../../../overview/ServerCharts';
import { primaryAddressOf } from '../../../overview/serverState';
import PowerControls from '../../../power/PowerControls';
import SearchDialog from '../../../search/SearchDialog';
import StartupCommand from '../../../startup/StartupCommand';
import StartupImage from '../../../startup/StartupImage';
import StartupVariables from '../../../startup/StartupVariables';
import { SAMPLE_USER_UUID, type SampleServer } from './sampleServer';

/*
 * The models the panel engine would give the previewed pages, filled with the sample servers. Their
 * actions do nothing: the frame blocks every click anyway.
 */

const noop = (): void => undefined;
const resolved = async (): Promise<void> => undefined;

/** A view bound to its model; whatever else the page passes (server, class name) goes through. */
function bind<Name extends ViewName>(
    View: ComponentType<ViewProps<Name>>,
    model: ViewModel<Name>
): ComponentType<never> {
    function BoundView(props: Partial<ViewProps<Name>>) {
        const viewProps = { ...props, model, Default: () => null } as unknown as ViewProps<Name>;

        return <View {...viewProps} />;
    }

    return BoundView as ComponentType<never>;
}

function metric(value: number, limit: number): ServerStatMetric {
    const share = limit > 0 ? value / limit : 0;

    return { value, limit, alarm: share > 0.9 ? 'danger' : share > 0.8 ? 'warning' : null };
}

export const sampleUser = {
    uuid: SAMPLE_USER_UUID,
    username: 'alex',
    email: 'alex@example.com',
    rootAdmin: true,
} as unknown as PanelHost['user'];

export function sampleField(name: string, value = '', type: 'text' | 'email' | 'password' = 'text'): FieldModel {
    return { fieldProps: { name, value, type, onChange: noop, onBlur: noop }, setValue: noop, error: null };
}

export function sampleCard({ server, usage }: SampleServer) {
    const { identifier, uuid, name, description, limits } = server.attributes;

    return {
        identifier,
        uuid,
        name,
        description,
        address: primaryAddressOf(server),
        state: {
            kind: 'ready' as const,
            power: usage.state,
            cpu: metric(usage.cpu, limits.cpu),
            memory: metric(usage.memory, limits.memory * 1024 ** 2),
            disk: metric(usage.disk, limits.disk * 1024 ** 2),
        },
        permissions: { start: true, stop: true, restart: true, console: true },
        actions: { start: noop, stop: noop, restart: noop },
        sending: false,
    };
}

const CONSOLE_LINES = [
    'Starting minecraft server version 1.21.4',
    'Loading properties',
    'Default game type: SURVIVAL',
    'Starting Minecraft server on 0.0.0.0:25565',
    'Preparing level "world"',
    'Preparing spawn area: 100%',
    'Done (6.214s)! For help, type "help"',
    'Alex joined the game',
    'Steve joined the game',
    'Saving chunks for level "world"',
];

function SampleTerminal({ className }: TerminalCanvasProps) {
    const { console_font_size: fontSize } = usePlasmaSettings();

    return (
        <div className={className}>
            <pre
                className='overflow-hidden whitespace-pre-wrap font-mono text-on-terminal'
                style={{ fontSize, lineHeight: 1.35 }}
            >
                {CONSOLE_LINES.map((line, index) => `[12:04:${24 + index} INFO]: ${line}`).join('\n')}
            </pre>
        </div>
    );
}

const terminal: ServerTerminalModel = {
    Terminal: SampleTerminal,
    loading: false,
    failed: false,
    retry: noop,
    scrolledUp: false,
    scrollToBottom: noop,
    command: {
        allowed: true,
        disabled: false,
        value: '',
        history: [],
        setValue: noop,
        previous: noop,
        next: noop,
        submit: noop,
    },
};

const SAMPLES = 20;

/** A curve that moves around `base`, one sample per second. */
function wave(base: number, swing: number, phase: number): number[] {
    return Array.from(
        { length: SAMPLES },
        (_, index) => base + swing * Math.sin(index / 2.2 + phase) + (swing / 3) * Math.cos(index * 1.7)
    );
}

function graphs({ server, usage }: SampleServer): ServerGraphsModel {
    const points = (values: readonly number[]) => values.map((value, index) => ({ t: index * 1000, value }));
    const tx = wave(420_000, 160_000, 2);

    return {
        live: true,
        windowMs: SAMPLES * 1000,
        cpu: { points: points([...wave(usage.cpu, 14, 0).slice(1), usage.cpu]), limit: server.attributes.limits.cpu },
        memory: {
            points: points([...wave(usage.memory / 1024 ** 2, 180, 1).slice(1), usage.memory / 1024 ** 2]),
            limit: server.attributes.limits.memory,
        },
        network: {
            points: wave(900_000, 320_000, 0).map((rx, index) => ({ t: index * 1000, rx, tx: tx[index] ?? 0 })),
        },
    };
}

function stats({ server, usage }: SampleServer): ServerStatsModel {
    const { limits } = server.attributes;

    return {
        state: usage.state,
        address: primaryAddressOf(server),
        uptime: 1,
        cpu: metric(usage.cpu, limits.cpu),
        memory: metric(usage.memory, limits.memory * 1024 ** 2),
        disk: metric(usage.disk, limits.disk * 1024 ** 2),
        network: { rx: 1.2 * 1024 ** 2, tx: 640 * 1024 },
    };
}

function power({ server, usage }: SampleServer): ServerPowerModel {
    return {
        state: usage.state,
        connected: true,
        permissions: { start: true, stop: true, restart: true },
        enabled: { start: false, stop: true, restart: true, kill: true },
        killable: false,
        actions: { start: noop, stop: noop, restart: noop, kill: noop },
        server,
    };
}

const variables: StartupVariablesModel = {
    canEdit: true,
    update: resolved,
    variables: [
        {
            key: 'SERVER_JARFILE',
            name: 'Server jar file',
            description: 'The jar the server starts.',
            value: 'server.jar',
            defaultValue: 'server.jar',
            editable: true,
            control: { kind: 'text' },
        },
        {
            key: 'MINECRAFT_VERSION',
            name: 'Minecraft version',
            description: 'The version to install.',
            value: '1.21.4',
            defaultValue: 'latest',
            editable: true,
            control: { kind: 'text' },
        },
    ],
};

function fileEntry(name: string, directory: boolean, size: number): FileManagerEntry {
    const mode = directory ? 'drwxr-xr-x' : '-rw-r--r--';
    const modifiedAt = '2026-12-20T10:00:00Z';
    const mimetype = directory ? 'inode/directory' : 'text/plain';

    return {
        name,
        path: `/${name}`,
        kind: directory ? 'directory' : 'file',
        size,
        mimetype,
        mode,
        modeBits: directory ? '0755' : '0644',
        modifiedAt,
        openable: true,
        extractable: false,
        destination: null,
        file: {
            object: 'file_object',
            attributes: {
                name,
                mode,
                mode_bits: directory ? '0755' : '0644',
                size,
                is_file: !directory,
                is_symlink: false,
                mimetype,
                created_at: modifiedAt,
                modified_at: modifiedAt,
            },
        } as FileManagerEntry['file'],
    };
}

/** The rows give the view the API's file only; the engine derives the model from it. */
function SampleFileDetails(props: { readonly file: FileManagerEntry['file'] }) {
    const { name, is_file: isFile, size, modified_at: modifiedAt } = props.file.attributes;
    const model = { name, kind: isFile ? 'file' : 'directory', size, modifiedAt };
    const viewProps = { ...props, model, Default: () => null } as unknown as ViewProps<'server.files.details'>;

    return <FileDetails {...viewProps} />;
}

function files({ server }: SampleServer): FileManagerModel {
    const entries = [
        fileEntry('plugins', true, 0),
        fileEntry('world', true, 0),
        fileEntry('server.properties', false, 1480),
        fileEntry('server.jar', false, 48_200_000),
    ];

    return {
        directory: '/',
        breadcrumbs: [],
        entries,
        truncated: false,
        loading: false,
        refreshing: false,
        selection: [],
        permissions: { create: true, update: true, delete: true, archive: true },
        newFileDestination: { to: '/' },
        uploads: [],
        resolve: (name) => name,
        slot: {
            server,
            directory: '/',
            files: entries.map(({ file }) => file),
            selectedFiles: [],
            isFetching: false,
            setSelectedFiles: noop,
            refresh: resolved,
        },
        actions: {
            open: resolved,
            navigate: resolved,
            newFile: resolved,
            select: noop,
            refresh: resolved,
            createDirectory: resolved,
            rename: resolved,
            move: resolved,
            remove: resolved,
            copy: resolved,
            archive: resolved,
            extract: resolved,
            chmod: resolved,
            download: resolved,
            upload: resolved,
            cancelUpload: noop,
            clearUploads: noop,
        },
    };
}

const search: AppSearchModel = {
    open: false,
    show: noop,
    close: noop,
    shortcut: { aria: 'Control+/', label: 'Ctrl+/' } as unknown as AppSearchModel['shortcut'],
    field: sampleField('search'),
    results: [],
    loading: false,
    searched: false,
    error: null,
};

/** Every nested view of the previewed pages, for one server. */
export function sampleViews(sample: SampleServer, all: readonly SampleServer[]): PanelHost['views'] {
    const { server } = sample;
    const manager = files(sample);

    /** The list gives the card its server only; the engine derives the model from it. */
    function SampleCard(props: { readonly server: SampleServer['server'] }) {
        const match = all.find((item) => item.server.attributes.uuid === props.server.attributes.uuid) ?? sample;
        const cardProps = {
            ...props,
            model: sampleCard(match),
            Default: () => null,
        } as unknown as ViewProps<'dashboard.serverCard'>;

        return <ServerCard {...cardProps} />;
    }

    return {
        'app.search': bind<'app.search'>(SearchDialog, search),
        // The card passes its own model to its parts.
        'dashboard.serverCard': SampleCard as ComponentType<never>,
        'dashboard.serverCard.identity': ServerCardIdentity as ComponentType<never>,
        'dashboard.serverCard.address': ServerCardAddress as ComponentType<never>,
        'dashboard.serverCard.metrics': ServerCardMetrics as ComponentType<never>,
        'server.terminal': bind<'server.terminal'>(ConsoleTerminal, terminal),
        'server.stats': bind<'server.stats'>(ServerStats, stats(sample)),
        'server.graphs': bind<'server.graphs'>(ServerCharts, graphs(sample)),
        'server.power': bind<'server.power'>(PowerControls, power(sample)),
        'server.startup.command': bind<'server.startup.command'>(StartupCommand, {
            command: server.attributes.invocation,
        }),
        'server.startup.image': bind<'server.startup.image'>(StartupImage, {
            image: server.attributes.docker_image,
            images: [
                { label: 'Java 21', value: server.attributes.docker_image },
                { label: 'Java 17', value: 'ghcr.io/pterodactyl/yolks:java_17' },
            ],
            custom: false,
            allowed: true,
            pending: false,
            select: resolved,
        }),
        'server.startup.variables': bind<'server.startup.variables'>(StartupVariables, variables),
        'server.files.manager': bind<'server.files.manager'>(FileManager, manager),
        'server.files.manager.toolbar': FileManagerToolbar as ComponentType<never>,
        'server.files.manager.list': FileManagerList as ComponentType<never>,
        'server.files.manager.selection': FileManagerSelection as ComponentType<never>,
        'server.files.details': SampleFileDetails as ComponentType<never>,
        'account.email': bind<'account.email'>(EmailCard, {
            fields: {
                email: sampleField('email', 'alex@example.com', 'email'),
                password: sampleField('password', '', 'password'),
            },
            submit: noop,
            canSubmit: true,
            submitting: false,
        }),
    };
}

export const sampleLogin: LoginFormModel = {
    fields: { username: sampleField('username'), password: sampleField('password', '', 'password') },
    submit: noop,
    canSubmit: true,
    submitting: false,
    Captcha: null,
    forgotPassword: { to: '/auth/password' },
    route: { pathname: '/auth/login', search: {}, params: {} },
} as LoginFormModel;

const SERVER_PAGES: readonly (readonly [id: string, label: string, icon: string, path: string])[] = [
    ['index', 'Console', 'terminal', ''],
    ['files', 'Files', 'folder', '/files'],
    ['databases', 'Databases', 'database', '/databases'],
    ['schedules', 'Schedules', 'calendar', '/schedules'],
    ['users', 'Users', 'users', '/users'],
    ['backups', 'Backups', 'archive', '/backups'],
    ['network', 'Network', 'network', '/network'],
    ['startup', 'Startup', 'rocket', '/startup'],
    ['settings', 'Settings', 'settings', '/settings'],
    ['activity', 'Activity', 'activity', '/activity'],
];

function serverNav(identifier: string): readonly NavItem[] {
    return SERVER_PAGES.map(([id, label, icon, path], order) => ({
        id,
        label,
        icon,
        destination: { to: `/server/$id${path}`, params: { id: identifier } } as NavItem['destination'],
        group: null,
        order,
        exact: id === 'index',
    }));
}

export function sampleServerLayout({ server, usage }: SampleServer): ServerLayoutModel {
    const { name, identifier, uuid, internal_id: internalId } = server.attributes;

    return {
        name,
        identifier,
        uuid,
        internalId: Number(internalId),
        state: usage.state as ServerRunState,
        conflict: null,
        adminLink: null,
        nav: { items: serverNav(identifier) },
        server,
    };
}

export function sampleApp(
    area: AppLayoutModel['area'],
    scheme: 'dark' | 'light',
    logoUrl: string | null
): AppLayoutModel {
    return {
        brand: { name: 'Plasma', logoUrl },
        links: [
            { id: 'dashboard', label: 'Dashboard', destination: { to: '/' }, exact: true, icon: 'layers' },
            { id: 'admin', label: 'Admin', destination: { to: '/panel' }, exact: false, icon: 'user-cog' },
            {
                id: 'account',
                label: 'Account Settings',
                destination: { to: '/account' },
                exact: false,
                icon: 'user-round',
            },
        ],
        area,
        user: { uuid: SAMPLE_USER_UUID, username: 'alex', email: 'alex@example.com', avatar: null, rootAdmin: true },
        scheme,
        preference: scheme,
        schemes: ['dark', 'light'],
        setScheme: noop,
        signOut: noop,
        signingOut: false,
    };
}
