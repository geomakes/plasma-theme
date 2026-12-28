/** A plain object, as JSON and the panel's config deliver them: narrows `unknown` without a cast. */
export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
