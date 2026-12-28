import {
    Activity,
    BookOpen,
    Calendar,
    CloudUpload,
    Cog,
    Database,
    FileText,
    FolderOpen,
    Gamepad2,
    Gauge,
    Globe,
    HardDrive,
    HelpCircle,
    House,
    Image as ImageIcon,
    Key,
    LifeBuoy,
    Lightbulb,
    LineChart,
    Link2,
    ListTree,
    Lock,
    Mail,
    Megaphone,
    MessageCircle,
    Network,
    Palette,
    Rocket,
    Server,
    Settings,
    ShoppingBag,
    Sliders,
    Store,
    Table,
    Terminal,
    UserCircle,
    Users,
    type LucideIcon,
} from 'lucide-react';
import type { AdminLink, LinkFields, LinkScope } from '../../../editorApi';
import type { EditorOption } from '../../../editorModel';

/*
 * Navigation links domain data: the scopes, permissions and curated lucide icons the editor
 * offers, plus the pure mappings between the API shape and the rows on screen.
 */

export const LINK_QUERY_KEY = ['plasma-editor', 'links'] as const;

/** A link is a site path (not protocol-relative) or an absolute http(s) URL. */
export const LINK_SHAPE = /^(?:\/(?!\/)\S*|https?:\/\/\S+)$/;

/** The scope tabs in display order. `always` ("Everywhere") has no defaults to reset. */
export const SCOPE_OPTIONS: readonly { readonly value: LinkScope; readonly label: string }[] = [
    { value: 'server', label: 'Server Links' },
    { value: 'dashboard', label: 'Dashboard' },
    { value: 'account', label: 'Account' },
    { value: 'always', label: 'Everywhere' },
];

export const SCOPE_LABELS: Record<LinkScope, string> = {
    server: 'Server',
    dashboard: 'Dashboard',
    account: 'Account',
    always: 'Everywhere',
};

export const SCOPE_DESCRIPTIONS: Record<LinkScope, string> = {
    server: 'The server sidebar. Categories are dropdowns, each holding its own links.',
    dashboard: 'Top-level links for the dashboard area.',
    account: 'Top-level links for the account area.',
    always: 'Links that appear in every area under Links. This scope has no defaults.',
};

export const PERMISSION_OPTIONS: readonly EditorOption[] = [
    { value: '', label: 'None (visible to all)' },
    { value: 'control.console', label: 'Console' },
    { value: 'file.*', label: 'Files' },
    { value: 'database.*', label: 'Databases' },
    { value: 'backup.*', label: 'Backups' },
    { value: 'schedule.*', label: 'Schedules' },
    { value: 'allocation.*', label: 'Network' },
    { value: 'startup.*', label: 'Startup' },
    { value: 'user.*', label: 'Users' },
    { value: 'activity.*', label: 'Activity' },
    { value: 'settings.*', label: 'Settings' },
];

export interface IconChoice {
    readonly name: string;
    readonly icon: LucideIcon;
}

export const LINK_ICON_CHOICES: readonly IconChoice[] = [
    { name: 'activity', icon: Activity },
    { name: 'book-open', icon: BookOpen },
    { name: 'calendar', icon: Calendar },
    { name: 'cloud-upload', icon: CloudUpload },
    { name: 'cog', icon: Cog },
    { name: 'database', icon: Database },
    { name: 'file-text', icon: FileText },
    { name: 'folder-open', icon: FolderOpen },
    { name: 'gamepad-2', icon: Gamepad2 },
    { name: 'gauge', icon: Gauge },
    { name: 'globe', icon: Globe },
    { name: 'hard-drive', icon: HardDrive },
    { name: 'help-circle', icon: HelpCircle },
    { name: 'house', icon: House },
    { name: 'image', icon: ImageIcon },
    { name: 'key', icon: Key },
    { name: 'life-buoy', icon: LifeBuoy },
    { name: 'lightbulb', icon: Lightbulb },
    { name: 'line-chart', icon: LineChart },
    { name: 'link-2', icon: Link2 },
    { name: 'list-tree', icon: ListTree },
    { name: 'lock', icon: Lock },
    { name: 'mail', icon: Mail },
    { name: 'megaphone', icon: Megaphone },
    { name: 'message-circle', icon: MessageCircle },
    { name: 'network', icon: Network },
    { name: 'palette', icon: Palette },
    { name: 'rocket', icon: Rocket },
    { name: 'server', icon: Server },
    { name: 'settings', icon: Settings },
    { name: 'shopping-bag', icon: ShoppingBag },
    { name: 'sliders', icon: Sliders },
    { name: 'store', icon: Store },
    { name: 'table', icon: Table },
    { name: 'terminal', icon: Terminal },
    { name: 'user-circle', icon: UserCircle },
    { name: 'users', icon: Users },
];

const ICONS_BY_NAME: ReadonlyMap<string, LucideIcon> = new Map(
    LINK_ICON_CHOICES.map((choice) => [choice.name, choice.icon])
);

export function glyphFor(link: AdminLink): LucideIcon {
    return ICONS_BY_NAME.get(link.icon ?? '') ?? (link.type === 'dropdown' ? FolderOpen : Link2);
}

export function byOrder(left: AdminLink, right: AdminLink): number {
    return left.order - right.order || left.id - right.id;
}

/**
 * The ids of every link after some of them were reordered. A search hides links; the server numbers
 * the ids it receives from 0, so sending the visible ones alone would mix them with the hidden ones.
 */
export function orderWithHidden(all: readonly AdminLink[], reordered: readonly number[]): readonly number[] {
    const moved = new Set(reordered);
    const next = reordered.values();

    return all.map(({ id }) => (moved.has(id) ? (next.next().value ?? id) : id));
}

export function permissionLabel(permission: string | null): string | null {
    if (permission === null || permission === '') return null;

    return PERMISSION_OPTIONS.find((option) => option.value === permission)?.label ?? permission;
}

/** A category matches when it or any of its child links contains the term. */
export function matchesLink(link: AdminLink, term: string): boolean {
    const haystack = [
        link.label,
        link.url,
        link.icon ?? '',
        link.permission ?? '',
        ...link.children.flatMap((child) => [child.label, child.url, child.permission ?? '']),
    ]
        .join(' ')
        .toLowerCase();

    return haystack.includes(term);
}

/** The writable fields of an existing link, so a toggle keeps every other value intact. */
export function fieldsOf(link: AdminLink): LinkFields {
    return {
        type: link.type === 'dropdown' ? 'dropdown' : 'link',
        label: link.label,
        url: link.url,
        icon: link.icon,
        new_tab: link.new_tab,
        enabled: link.enabled,
        permission: link.permission,
    };
}
