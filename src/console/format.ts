/**
 * A server's uptime as a compact duration: "1d 2h 3m" from a day up, "2h 3m 4s" below one.
 * Negative or non-finite input counts as zero.
 */
export function uptimeToString(milliseconds: number): string {
    const total = Number.isFinite(milliseconds) && milliseconds > 0 ? Math.floor(milliseconds / 1000) : 0;
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total / 3600) % 24);
    const minutes = Math.floor((total / 60) % 60);

    return days > 0 ? `${days}d ${hours}h ${minutes}m` : `${hours}h ${minutes}m ${total % 60}s`;
}
