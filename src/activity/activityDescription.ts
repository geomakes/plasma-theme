import type { TranslationValue, TranslationValues } from '@pterodactyl/sdk';
import type { ActivityProperties } from '@pterodactyl/sdk/theme';

/**
 * Wraps one interpolated description value in `<strong>` so it stands out in the sentence, leaving
 * booleans and the counts a plural reads untouched — the Panel's own activity entry behaviour.
 */
export function emphasizeActivityValue(value: TranslationValue): TranslationValue {
    if (Array.isArray(value)) return value.map(emphasizeActivityValue);
    if (value === true || value === false || value === null) return value;

    if (typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value).map(([key, item]) => [
                key,
                key === 'count' || key.endsWith('_count') ? item : emphasizeActivityValue(item),
            ])
        );
    }

    return `<strong>${String(value)}</strong>`;
}

/** The entry's properties ready for `<Translate>`: every interpolated value is emphasised. */
export function emphasizeActivityProperties(properties: ActivityProperties): TranslationValues {
    return Object.fromEntries(Object.entries(properties).map(([key, value]) => [key, emphasizeActivityValue(value)]));
}
