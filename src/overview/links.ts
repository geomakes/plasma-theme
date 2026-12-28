/*
 * Link hygiene for links that come from the panel's announcement and billing data: only http(s)
 * URLs without embedded credentials and same-site paths are rendered as anchors.
 */

export interface SafeLink {
    readonly href: string;
    readonly external: boolean;
}

/**
 * A same-site path that stays on this origin once a browser resolves it against the page URL.
 * `startsWith('/')` alone is not enough: browsers treat `\` as `/` in special-scheme URLs and
 * strip tab/newline, so `/\evil.example` or `/\t/evil.example` would resolve to another host.
 */
function isSameSitePath(value: string): boolean {
    if (!value.startsWith('/') || value.startsWith('//')) return false;
    try {
        return new URL(value, 'https://plasma.invalid').origin === 'https://plasma.invalid';
    } catch {
        return false;
    }
}

export function safeLink(value: string | null | undefined): SafeLink | null {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    if (trimmed === '') return null;
    if (isSameSitePath(trimmed)) return { href: trimmed, external: false };
    try {
        const url = new URL(trimmed);
        if ((url.protocol === 'https:' || url.protocol === 'http:') && url.username === '' && url.password === '') {
            return { href: trimmed, external: true };
        }
    } catch {
        return null;
    }

    return null;
}

/** An external billing/upgrade URL; a path or non-http scheme is refused. */
export function externalHttpLink(value: string | null | undefined): string | null {
    const link = safeLink(value);

    return link !== null && link.external ? link.href : null;
}
