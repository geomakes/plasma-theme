import type { SdkServer as Server } from '@pterodactyl/sdk';
import { isRecord } from '../core/records';

/**
 * The egg a server belongs to, read from the optional `relationships.egg` include. The SDK's
 * list type does not declare that include (the panel's ServerResource accepts `include=egg`), so
 * the payload is narrowed at runtime instead of cast.
 */
export function eggUuidOf(server: Server): string | null {
    const relationships: unknown = server.attributes.relationships;
    if (!isRecord(relationships)) return null;
    const egg = relationships.egg;
    if (!isRecord(egg) || !isRecord(egg.attributes)) return null;

    return typeof egg.attributes.uuid === 'string' ? egg.attributes.uuid : null;
}

/** Only an http(s) URL or a same-origin path is used as artwork; anything else renders no image. */
export function safeImageUrl(value: string | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    const url = value.trim();
    if (url === '') return null;
    if (url.startsWith('/') && !url.startsWith('//')) return url;
    try {
        const parsed = new URL(url);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return url;
    } catch {
        return null;
    }

    return null;
}
