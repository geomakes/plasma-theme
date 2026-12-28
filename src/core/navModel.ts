import { z } from './zod';
import { EXTENSION_ID } from './extension';

/*
 * The admin-managed navigation ("Plasma links"): links grouped by scope, server links in categories
 * (`dropdown` rows with children), and `badge` rows that hide or label an extension screen's item.
 * This module parses the API payload and decides what a user sees; the shell only draws it.
 */

export const NAV_SCOPES = ['always', 'dashboard', 'account', 'server'] as const;
export type NavScope = (typeof NAV_SCOPES)[number];

const nullableText = z.string().nullable().catch(null);

const linkFields = {
    id: z.number().int(),
    type: z.enum(['link', 'dropdown', 'badge']).catch('link'),
    scope: z.enum(NAV_SCOPES).catch('always'),
    label: z.string(),
    url: z.string().catch(''),
    icon: nullableText,
    new_tab: z.boolean().catch(false),
    enabled: z.boolean().catch(true),
    permission: nullableText,
    order: z.number().catch(0),
    badge_text: nullableText,
    badge_background: nullableText,
    badge_color: nullableText,
    badge_icon: nullableText,
};

const childLinkSchema = z.object(linkFields);

export const plasmaLinkSchema = z.object({
    ...linkFields,
    // One bad child is dropped, not the whole category.
    children: z
        .array(z.unknown())
        .catch([])
        .transform((children) => children.flatMap((child) => parseOne(childLinkSchema, child))),
});

export type PlasmaLink = z.output<typeof plasmaLinkSchema>;
export type PlasmaChildLink = z.output<typeof childLinkSchema>;

function parseOne<T>(schema: z.ZodType<T>, value: unknown): T[] {
    const result = schema.safeParse(value);

    return result.success ? [result.data] : [];
}

/** The `GET …/links` body; rows that do not parse are skipped so one bad row cannot empty the menu. */
export const plasmaLinksResponseSchema = z.object({
    links: z.array(z.unknown()).transform((rows) => rows.flatMap((row) => parseOne(plasmaLinkSchema, row))),
});

/**
 * Whether granted server permissions allow `required`, with the panel's rules
 * (resources/scripts/plugins/usePermissions.ts): `*` grants all, `file.*` needs any `file.` permission.
 * An empty requirement is always allowed.
 */
export function isPermitted(granted: readonly string[], required: string | null): boolean {
    if (required === null || required.trim() === '') return true;
    if (granted[0] === '*') return true;
    if (required.endsWith('.*')) {
        const prefix = required.slice(0, -1);

        return granted.some((permission) => permission.startsWith(prefix));
    }

    return granted.includes(required);
}

export interface VisibleLink {
    readonly id: number;
    readonly label: string;
    readonly url: string;
    readonly icon: string | null;
    readonly newTab: boolean;
    readonly badge: LinkBadge | null;
}

export interface LinkBadge {
    readonly text: string;
    readonly background: string | null;
    readonly color: string | null;
    readonly icon: string | null;
}

export interface VisibleCategory {
    readonly id: number;
    readonly label: string;
    readonly icon: string | null;
    readonly links: readonly VisibleLink[];
}

function badgeOf(link: PlasmaChildLink): LinkBadge | null {
    const text = link.badge_text?.trim() ?? '';

    return text === ''
        ? null
        : { text, background: link.badge_background, color: link.badge_color, icon: link.badge_icon };
}

function toVisible(link: PlasmaChildLink): VisibleLink {
    return {
        id: link.id,
        label: link.label,
        url: link.url,
        icon: link.icon,
        newTab: link.new_tab,
        badge: badgeOf(link),
    };
}

function byOrder(a: { order: number }, b: { order: number }): number {
    return a.order - b.order;
}

/**
 * The links of a scope a user may see: enabled, permitted, in order. A `dropdown` row becomes a
 * category of its visible children and is left out when none remain; `badge` rows are not links.
 */
export function visibleNavigation(
    links: readonly PlasmaLink[],
    scope: NavScope,
    granted: readonly string[]
): readonly VisibleCategory[] {
    const allowed = (link: PlasmaChildLink) => link.enabled && isPermitted(granted, link.permission);

    return links
        .filter((link) => link.scope === scope && link.type !== 'badge' && allowed(link))
        .sort(byOrder)
        .flatMap((link): VisibleCategory[] => {
            if (link.type === 'dropdown') {
                const children = [...link.children].filter(allowed).sort(byOrder).map(toVisible);

                return children.length > 0
                    ? [{ id: link.id, label: link.label, icon: link.icon, links: children }]
                    : [];
            }

            // A plain top-level link is a category of one, drawn without a heading.
            return [{ id: link.id, label: '', icon: null, links: [toVisible(link)] }];
        });
}

export interface ScreenBadgeRule {
    readonly hidden: boolean;
    readonly badge: LinkBadge | null;
}

/** `badge` rows keyed by `<extension id>:<screen id>`, which hide or label that screen's nav item. */
export function screenBadgeRules(links: readonly PlasmaLink[], scope: NavScope): ReadonlyMap<string, ScreenBadgeRule> {
    return new Map(
        links
            .filter((link) => link.type === 'badge' && link.scope === scope)
            .map((link) => [link.url, { hidden: !link.enabled, badge: badgeOf(link) }] as const)
    );
}

export function screenBadgeKey(extensionId: string, screenId: string): string {
    return `${extensionId}:${screenId}`;
}

/** Where a custom link points once a server's id is known. */
export type LinkTarget =
    | {
          readonly kind: 'screen';
          readonly extension: string;
          readonly screen: string;
          readonly serverId: string | null;
          /** The path to load when the screen is not registered on this page. */
          readonly fallbackPath: string;
      }
    | { readonly kind: 'path'; readonly pathname: string }
    | { readonly kind: 'external'; readonly href: string };

const SERVER_PATH = /^\/server\/\$id(\/.*)?$/;
const SAFE_EXTERNAL = /^(?:https?:\/\/|mailto:)\S+$/i;

/** Plasma's own server screen paths, which are extension destinations rather than core routes. */
const PLASMA_SERVER_SCREENS: ReadonlyMap<string, string> = new Map([['/dashboard', 'dashboard']]);

/**
 * Resolves a stored link URL: `$id` takes the server's short id; a same-site path stays in the app;
 * http(s) and mailto open as external links. Anything else (e.g. `javascript:`) resolves to null.
 */
export function resolveLinkTarget(url: string, serverId: string | null): LinkTarget | null {
    const trimmed = url.trim();
    const serverPath = SERVER_PATH.exec(trimmed);

    if (serverPath) {
        if (serverId === null) return null;
        const rest = serverPath[1] ?? '';
        const screen = PLASMA_SERVER_SCREENS.get(rest);

        const pathname = `/server/${encodeURIComponent(serverId)}${rest}`;

        if (screen !== undefined) {
            return { kind: 'screen', extension: EXTENSION_ID, screen, serverId, fallbackPath: pathname };
        }

        return { kind: 'path', pathname };
    }
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return { kind: 'path', pathname: trimmed };
    if (SAFE_EXTERNAL.test(trimmed)) return { kind: 'external', href: trimmed };

    return null;
}
