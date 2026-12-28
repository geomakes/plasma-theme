/**
 * SFTP host overrides (`sftp_host_overrides`): the admin maps the host the panel reports (an IP or
 * a hostname) to a friendlier FQDN. One `from=to` mapping per line; blank lines and `#` comments
 * are ignored. The override only changes what the theme displays — the panel keeps reporting the
 * real address.
 */
export function parseSftpHostOverrides(value: unknown): ReadonlyMap<string, string> {
    const map = new Map<string, string>();

    for (const raw of String(value ?? '').split('\n')) {
        const line = raw.trim();
        if (line === '' || line.startsWith('#')) continue;
        const at = line.indexOf('=');
        if (at <= 0) continue;
        const from = line.slice(0, at).trim().toLowerCase();
        const to = line.slice(at + 1).trim();
        if (from !== '' && to !== '') map.set(from, to);
    }

    return map;
}

/** The override for `host`, or the host itself when there is no mapping. */
export function applySftpHostOverride(host: string, value: unknown): string {
    const mapped = parseSftpHostOverrides(value).get(host.trim().toLowerCase());

    return mapped ?? host;
}
